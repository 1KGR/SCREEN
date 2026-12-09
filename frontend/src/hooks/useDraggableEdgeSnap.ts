import React, { useCallback, useEffect, useRef, useState } from "react";

export type SnapEdge =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "left"
  | "right";

export interface DraggableEdgeSnapOptions {
  /** Minimum margin from viewport edges in pixels */
  edgePadding?: number;
  /** Width & height of the draggable pet dock element in pixels */
  elementSize?: { width: number; height: number };
  /** Optional extra bottom clearance (e.g., for bottom 35mm filmstrip) */
  safeBottomOffset?: number;
  /** Initial snapped edge when no saved position exists */
  initialEdge?: SnapEdge;
  /** localStorage key to persist user's preferred edge */
  storageKey?: string;
}

export interface Point {
  x: number;
  y: number;
}

const CLICK_THRESHOLD_PX = 6;

function computeSnapPoint(
  current: Point,
  vw: number,
  vh: number,
  size: { width: number; height: number },
  padding: number,
  safeBottom: number
): { point: Point; edge: SnapEdge } {
  const minX = padding;
  const maxX = Math.max(minX, vw - size.width - padding);
  const minY = padding + 44;
  const maxY = Math.max(minY, vh - size.height - padding - safeBottom);

  const clampedX = Math.max(minX, Math.min(maxX, current.x));
  const clampedY = Math.max(minY, Math.min(maxY, current.y));

  const distLeft = Math.abs(clampedX - minX);
  const distRight = Math.abs(maxX - clampedX);
  const snapX = distLeft <= distRight ? minX : maxX;
  const horizSide = distLeft <= distRight ? "left" : "right";

  const nearTop = clampedY - minY < 90;
  const nearBottom = maxY - clampedY < 90;

  let snapY = clampedY;
  let edge: SnapEdge = horizSide;

  if (nearTop) {
    snapY = minY;
    edge = horizSide === "left" ? "top-left" : "top-right";
  } else if (nearBottom) {
    snapY = maxY;
    edge = horizSide === "left" ? "bottom-left" : "bottom-right";
  }

  return { point: { x: snapX, y: snapY }, edge };
}

function edgeToPoint(
  edge: SnapEdge,
  vw: number,
  vh: number,
  size: { width: number; height: number },
  padding: number,
  safeBottom: number
): Point {
  const minX = padding;
  const maxX = Math.max(minX, vw - size.width - padding);
  const minY = padding + 44;
  const maxY = Math.max(minY, vh - size.height - padding - safeBottom);
  const midY = Math.max(minY, Math.min(maxY, (vh - size.height) / 2));

  switch (edge) {
    case "top-left":
      return { x: minX, y: minY };
    case "top-right":
      return { x: maxX, y: minY };
    case "bottom-left":
      return { x: minX, y: maxY };
    case "bottom-right":
      return { x: maxX, y: maxY };
    case "left":
      return { x: minX, y: midY };
    case "right":
      return { x: maxX, y: midY };
  }
}

export function useDraggableEdgeSnap(options: DraggableEdgeSnapOptions = {}) {
  const {
    edgePadding = 16,
    elementSize = { width: 152, height: 164 },
    safeBottomOffset = 92,
    initialEdge = "bottom-right",
    storageKey = "dr_screenplay_pet_snap_edge_v1",
  } = options;

  const [position, setPosition] = useState<Point>(() => {
    if (typeof window === "undefined") return { x: 24, y: 24 };
    const savedEdge =
      (window.localStorage.getItem(storageKey) as SnapEdge | null) ?? initialEdge;
    return edgeToPoint(
      savedEdge,
      window.innerWidth,
      window.innerHeight,
      elementSize,
      edgePadding,
      safeBottomOffset
    );
  });

  const [snappedEdge, setSnappedEdge] = useState<SnapEdge>(() => {
    if (typeof window === "undefined") return initialEdge;
    return (
      (window.localStorage.getItem(storageKey) as SnapEdge | null) ?? initialEdge
    );
  });

  const [isDragging, setIsDragging] = useState(false);

  const posRef = useRef<Point>(position);
  posRef.current = position;

  const dragMetaRef = useRef({
    dragging: false,
    movedBeyondClick: false,
    startPointerX: 0,
    startPointerY: 0,
    originX: 0,
    originY: 0,
  });

  const rafRef = useRef<number | null>(null);

  const animateTo = useCallback((target: Point) => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const step = () => {
      const curr = posRef.current;
      const dx = target.x - curr.x;
      const dy = target.y - curr.y;

      if (Math.hypot(dx, dy) < 0.75) {
        posRef.current = target;
        setPosition(target);
        rafRef.current = null;
        return;
      }

      const next = {
        x: curr.x + dx * 0.24,
        y: curr.y + dy * 0.24,
      };
      posRef.current = next;
      setPosition(next);
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    const onResize = () => {
      const next = edgeToPoint(
        snappedEdge,
        window.innerWidth,
        window.innerHeight,
        elementSize,
        edgePadding,
        safeBottomOffset
      );
      animateTo(next);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [snappedEdge, elementSize, edgePadding, safeBottomOffset, animateTo]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    e.currentTarget.setPointerCapture(e.pointerId);
    dragMetaRef.current = {
      dragging: true,
      movedBeyondClick: false,
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      originX: posRef.current.x,
      originY: posRef.current.y,
    };
  }, []);

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const meta = dragMetaRef.current;
      if (!meta.dragging) return;

      const dx = e.clientX - meta.startPointerX;
      const dy = e.clientY - meta.startPointerY;

      if (!meta.movedBeyondClick && Math.hypot(dx, dy) > CLICK_THRESHOLD_PX) {
        meta.movedBeyondClick = true;
        setIsDragging(true);
      }

      if (!meta.movedBeyondClick) return;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const clampedX = Math.max(
        edgePadding,
        Math.min(vw - elementSize.width - edgePadding, meta.originX + dx)
      );
      const clampedY = Math.max(
        edgePadding + 44,
        Math.min(
          vh - elementSize.height - edgePadding - safeBottomOffset,
          meta.originY + dy
        )
      );

      const next = { x: clampedX, y: clampedY };
      posRef.current = next;
      setPosition(next);
    },
    [edgePadding, elementSize, safeBottomOffset]
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const meta = dragMetaRef.current;
      if (!meta.dragging) return;

      meta.dragging = false;
      setIsDragging(false);

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      if (!meta.movedBeyondClick) return;

      const snapped = computeSnapPoint(
        posRef.current,
        window.innerWidth,
        window.innerHeight,
        elementSize,
        edgePadding,
        safeBottomOffset
      );

      setSnappedEdge(snapped.edge);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey, snapped.edge);
      }
      animateTo(snapped.point);
    },
    [elementSize, edgePadding, safeBottomOffset, storageKey, animateTo]
  );

  const wasDragged = useCallback(() => dragMetaRef.current.movedBeyondClick, []);

  return {
    position,
    snappedEdge,
    isDragging,
    wasDragged,
    snapToEdge: (edge: SnapEdge) => {
      setSnappedEdge(edge);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey, edge);
        animateTo(
          edgeToPoint(
            edge,
            window.innerWidth,
            window.innerHeight,
            elementSize,
            edgePadding,
            safeBottomOffset
          )
        );
      }
    },
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
    },
  };
}

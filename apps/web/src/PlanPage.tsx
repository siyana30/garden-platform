import { useEffect, useMemo, useRef, useState, type ComponentType, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  deleteSiteFile,
  getPlan,
  getSite,
  savePlanScale,
  savePlanShapes,
  siteFileUrl,
  type Brief,
  type Plan,
  type PlanShape,
  type PlanShapeKind,
  type Site,
} from "./api";
import { displayName } from "./constants";
import {
  BedIcon,
  CheckIcon,
  CloseIcon,
  FenceIcon,
  GarageIcon,
  HandIcon,
  HouseIcon,
  MinusIcon,
  OtherIcon,
  PatioIcon,
  PlusIcon,
  RulerIcon,
  TrashIcon,
  TreeIcon,
  UndoIcon,
} from "./PlanIcons";
import "./plan.css";

type Point = [number, number];
type AreaKind = Exclude<PlanShapeKind, "tree">;
type Tool = "select" | "scale" | "tree" | AreaKind;
interface View {
  zoom: number; // screen pixels per plan pixel
  tx: number; // screen position of the plan's origin
  ty: number;
}

const KIND_LABELS: Record<PlanShapeKind, string> = {
  boundary: "Fence",
  building: "House",
  patio: "Patio",
  garage: "Garage",
  tree: "Tree",
  bed: "Planting bed",
  other: "Other",
};

const AREA_TOOLS: { tool: AreaKind; icon: ComponentType }[] = [
  { tool: "boundary", icon: FenceIcon },
  { tool: "building", icon: HouseIcon },
  { tool: "patio", icon: PatioIcon },
  { tool: "garage", icon: GarageIcon },
  { tool: "bed", icon: BedIcon },
  { tool: "other", icon: OtherIcon },
];

const FILL: Record<PlanShapeKind, string> = {
  boundary: "none",
  building: "#c9ccc4",
  patio: "#e6dcc8",
  garage: "#9aa29a",
  tree: "#4f8a46",
  bed: "#b9d9a8",
  other: "#d7dbe3",
};

const DEFAULT_CANVAS = { w: 1600, h: 1000 };
const MIN_ZOOM = 0.02;
const MAX_ZOOM = 20;
const DRAG_THRESHOLD = 4;
// Shapes that can be dragged to a new place in select mode.
const MOVABLE: PlanShapeKind[] = ["tree", "bed"];

function messageOf(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.";
}

const newId = () => `new-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const round1 = (value: number) => Math.round(value * 10) / 10;
const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

// Distances and areas are in plan pixels; the scale turns them into metres.
function pathLength(points: Point[], closed: boolean): number {
  let total = 0;
  const count = closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % points.length];
    total += Math.hypot(bx - ax, by - ay);
  }
  return total;
}

function polygonArea(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % points.length];
    sum += ax * by - bx * ay;
  }
  return Math.abs(sum) / 2;
}

const centre = (points: Point[]): Point => [
  points.reduce((sum, p) => sum + p[0], 0) / points.length,
  points.reduce((sum, p) => sum + p[1], 0) / points.length,
];

const toSvg = (points: Point[]) => points.map((p) => p.join(",")).join(" ");

// Zooms by a factor, keeping the point under the cursor in place.
function zoomAt(view: View, sx: number, sy: number, factor: number): View {
  const zoom = clampZoom(view.zoom * factor);
  const k = zoom / view.zoom;
  return { zoom, tx: sx - (sx - view.tx) * k, ty: sy - (sy - view.ty) * k };
}

function fitView(containerW: number, containerH: number, w: number, h: number): View {
  const zoom = clampZoom(Math.min(containerW / w, containerH / h) * 0.92);
  return { zoom, tx: (containerW - w * zoom) / 2, ty: (containerH - h * zoom) / 2 };
}

interface Props {
  brief: Brief;
  onBack: () => void;
}

// The plan, full screen: the base sketch with the boundary, buildings, trees and other shapes drawn on it.
export function PlanPage({ brief, onBack }: Props) {
  const [site, setSite] = useState<Site | null>(null);
  const [loading, setLoading] = useState(true);
  const [baseFileId, setBaseFileId] = useState<string | null>(null);
  const [canvas, setCanvas] = useState<{ w: number; h: number } | null>(null);
  const [metresPerPixel, setMetresPerPixel] = useState<number | null>(null);
  const [shapes, setShapes] = useState<PlanShape[]>([]);
  const [baseImage, setBaseImage] = useState<HTMLImageElement | null>(null);

  const [tool, setTool] = useState<Tool>("select");
  const [drawPoints, setDrawPoints] = useState<Point[]>([]);
  const [drawName, setDrawName] = useState("");
  const [scalePoints, setScalePoints] = useState<Point[]>([]);
  const [scaleDistance, setScaleDistance] = useState("");
  const [treeDiameter, setTreeDiameter] = useState("6");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const [northDeg, setNorthDeg] = useState(0);
  const [compassOpen, setCompassOpen] = useState(false);

  const [view, setView] = useState<View>({ zoom: 1, tx: 0, ty: 0 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const fittedRef = useRef(false);
  const dragRef = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const [scaleDirty, setScaleDirty] = useState(false);
  const [shapesDirty, setShapesDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const imageFiles = useMemo(() => site?.files.filter((f) => f.mimeType.startsWith("image/")) ?? [], [site]);
  const W = canvas?.w ?? DEFAULT_CANVAS.w;
  const H = canvas?.h ?? DEFAULT_CANVAS.h;
  const selected = shapes.find((s) => s.id === selectedId) ?? null;
  const boundary = shapes.find((s) => s.kind === "boundary") ?? null;
  const unsaved = scaleDirty || shapesDirty;

  // Load the site (for its sketches) and the saved plan.
  useEffect(() => {
    Promise.all([getSite(brief.id), getPlan(brief.id)])
      .then(([loadedSite, plan]: [Site, Plan]) => {
        setSite(loadedSite);
        const firstImage = loadedSite.files.find((f) => f.mimeType.startsWith("image/"));
        setBaseFileId(plan.baseFileId ?? firstImage?.id ?? null);
        setMetresPerPixel(plan.metresPerPixel);
        setNorthDeg(plan.northDeg ?? 0);
        setShapes(plan.shapes);
        if (plan.canvasWidth && plan.canvasHeight) {
          setCanvas({ w: plan.canvasWidth, h: plan.canvasHeight });
        } else {
          // Save the canvas size with the first save, so the plan keeps its frame without the sketch.
          setScaleDirty(true);
        }
      })
      .catch((err) => setError(messageOf(err)))
      .finally(() => setLoading(false));
  }, [brief.id]);

  // The sketch sets the canvas size. A different size is saved with the next save.
  useEffect(() => {
    setBaseImage(null);
    if (!baseFileId) return;
    const image = new Image();
    image.onload = () => {
      setBaseImage(image);
      setCanvas((current) => {
        if (current && current.w === image.naturalWidth && current.h === image.naturalHeight) return current;
        setScaleDirty(true);
        return { w: image.naturalWidth, h: image.naturalHeight };
      });
    };
    image.onerror = () => setError("The sketch could not be loaded.");
    image.src = siteFileUrl(brief.id, baseFileId);
  }, [brief.id, baseFileId]);

  // Track the size of the map area, so the plan can be fitted to it.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (fittedRef.current || size.w === 0 || size.h === 0) return;
    fittedRef.current = true;
    setView(fitView(size.w, size.h, W, H));
  }, [size, W, H]);

  // Mouse wheel zooms, as on a map. It has to be a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
      setView((current) => zoomAt(current, sx, sy, factor));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Dragging moves the map. A short press is a click, not a drag.
  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const start = { x: event.clientX, y: event.clientY, tx: view.tx, ty: view.ty, moved: false };
    dragRef.current = start;
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) d.moved = true;
      if (d.moved) setView((current) => ({ ...current, tx: d.tx + dx, ty: d.ty + dy }));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      suppressClick.current = dragRef.current?.moved ?? false;
      dragRef.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  // Trees and planting beds can be dragged to a new place. Other shapes stay where they are.
  function startMove(event: ReactPointerEvent<SVGGElement>, shape: PlanShape) {
    if (event.button !== 0 || tool !== "select" || !MOVABLE.includes(shape.kind)) return;
    event.stopPropagation(); // the map must not pan when a shape is dragged
    const startX = event.clientX;
    const startY = event.clientY;
    const zoom = view.zoom;
    const origin = shape.points.map((p) => [p[0], p[1]] as Point);
    let moved = false;
    const onMove = (e: PointerEvent) => {
      const screenDx = e.clientX - startX;
      const screenDy = e.clientY - startY;
      if (!moved && Math.hypot(screenDx, screenDy) > DRAG_THRESHOLD) moved = true;
      if (!moved) return;
      const dx = screenDx / zoom;
      const dy = screenDy / zoom;
      setShapes((current) =>
        current.map((s) =>
          s.id === shape.id ? { ...s, points: origin.map(([x, y]) => [round1(x + dx), round1(y + dy)] as Point) } : s,
        ),
      );
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (moved) {
        setShapesDirty(true);
        suppressClick.current = true; // the click that follows the drag should not select or deselect
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  // Screen position to plan position.
  function toPlan(clientX: number, clientY: number): Point | null {
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return [round1((sx - view.tx) / view.zoom), round1((sy - view.ty) / view.zoom)];
  }

  function placeTree(point: Point) {
    if (metresPerPixel === null) {
      setError("Set the scale first, so the crown can be drawn to its real size.");
      return;
    }
    const diameter = Number(treeDiameter.replace(",", "."));
    if (!Number.isFinite(diameter) || diameter <= 0 || diameter > 200) {
      setError("Enter the crown diameter in metres.");
      return;
    }
    const shape: PlanShape = { id: newId(), kind: "tree", label: "", points: [point], radiusM: diameter / 2 };
    setShapes((current) => [...current, shape]);
    setShapesDirty(true);
    setError(null);
  }

  function handleBackgroundClick(event: MouseEvent<HTMLDivElement>) {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    const point = toPlan(event.clientX, event.clientY);
    if (!point) return;
    if (tool === "select") {
      setSelectedId(null);
    } else if (tool === "scale") {
      if (scalePoints.length < 2) setScalePoints([...scalePoints, point]);
    } else if (tool === "tree") {
      placeTree(point);
    } else {
      setDrawPoints([...drawPoints, point]);
    }
  }

  function applyScale() {
    const metres = Number(scaleDistance.replace(",", "."));
    if (!Number.isFinite(metres) || metres <= 0) {
      setError("Enter the real distance between the two points, in metres.");
      return;
    }
    const pixels = Math.hypot(scalePoints[1][0] - scalePoints[0][0], scalePoints[1][1] - scalePoints[0][1]);
    if (pixels < 2) {
      setError("The two points are too close together.");
      return;
    }
    setMetresPerPixel(metres / pixels);
    setScaleDirty(true);
    setScalePoints([]);
    setScaleDistance("");
    setError(null);
    setTool("select");
  }

  function cancelScale() {
    setScalePoints([]);
    setScaleDistance("");
    setTool("select");
  }

  function finishShape() {
    if (tool === "select" || tool === "scale" || tool === "tree") return;
    if (drawPoints.length < 3) {
      setError("A shape needs at least 3 corners.");
      return;
    }
    const kind = tool;
    const shape: PlanShape = {
      id: newId(),
      kind,
      label: drawName.trim() || KIND_LABELS[kind],
      points: drawPoints,
      radiusM: null,
    };
    // A plan has one fence (boundary), so drawing a new one replaces the old.
    setShapes((current) =>
      kind === "boundary" ? [...current.filter((s) => s.kind !== "boundary"), shape] : [...current, shape],
    );
    setShapesDirty(true);
    setDrawPoints([]);
    setDrawName("");
    setError(null);
  }

  function cancelDrawing() {
    setDrawPoints([]);
    setDrawName("");
  }

  function chooseTool(next: Tool) {
    setError(null);
    setMessage(null);
    setConfirmDelete(false);
    setSelectedId(null);
    setDrawPoints([]);
    setScalePoints([]);
    setTool(next);
  }

  function removeShape(id: string) {
    setShapes((current) => current.filter((s) => s.id !== id));
    setShapesDirty(true);
    if (selectedId === id) setSelectedId(null);
  }

  function updateShape(id: string, changes: Partial<PlanShape>) {
    setShapes((current) => current.map((s) => (s.id === id ? { ...s, ...changes } : s)));
    setShapesDirty(true);
  }

  function updateSelected(changes: Partial<PlanShape>) {
    if (selected) updateShape(selected.id, changes);
  }

  function setCrownDiameter(value: string) {
    if (!selected || selected.kind !== "tree") return;
    const diameter = Number(value.replace(",", "."));
    if (Number.isFinite(diameter) && diameter > 0 && diameter <= 200) {
      updateSelected({ radiusM: diameter / 2 });
    }
  }

  // Keyboard: Enter finishes a shape, Escape cancels, Backspace undoes a corner, Delete removes the selection.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA")) return;
      if (event.key === "Enter" && drawPoints.length >= 3) {
        event.preventDefault();
        finishShape();
      } else if ((event.key === "v" || event.key === "V") && !event.metaKey && !event.ctrlKey) {
        chooseTool("select");
      } else if (event.key === "Escape") {
        if (drawPoints.length > 0) cancelDrawing();
        else if (scalePoints.length > 0) cancelScale();
        else chooseTool("select");
      } else if (event.key === "Backspace" && drawPoints.length > 0) {
        event.preventDefault();
        setDrawPoints(drawPoints.slice(0, -1));
      } else if (event.key === "Delete" && selectedId) {
        removeShape(selectedId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // The handlers read the current state, so they are re-bound on each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  // Sets which way north points on the plan. The plan itself is not turned.
  function changeNorth(degrees: number) {
    const normal = ((Math.round(degrees) % 360) + 360) % 360;
    setNorthDeg(normal);
    setScaleDirty(true);
  }

  function zoomBy(factor: number) {
    if (size.w === 0) return;
    setView((current) => zoomAt(current, size.w / 2, size.h / 2, factor));
  }

  function fit() {
    if (size.w === 0) return;
    setView(fitView(size.w, size.h, W, H));
  }

  function chooseBase(id: string) {
    setBaseFileId(id);
    // A different sketch has its own scale, so the old one no longer applies.
    setMetresPerPixel(null);
    setScaleDirty(true);
    setConfirmDelete(false);
    setMessage(null);
  }

  // Deletes the traced sketch. The plan keeps its shapes, scale and size.
  async function deleteSketch() {
    if (!baseFileId) return;
    setSaving(true);
    setError(null);
    try {
      // Save the scale and size first, so nothing about the plan depends on the sketch file.
      await savePlanScale(brief.id, { baseFileId, metresPerPixel, canvasWidth: W, canvasHeight: H, northDeg });
      await deleteSiteFile(brief.id, baseFileId);
      setSite((current) => (current ? { ...current, files: current.files.filter((f) => f.id !== baseFileId) } : current));
      setBaseFileId(null);
      setBaseImage(null);
      setScaleDirty(false);
      setConfirmDelete(false);
      setMessage("Sketch deleted. The plan is kept.");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      let latest: Plan | null = null;
      if (scaleDirty) {
        latest = await savePlanScale(brief.id, { baseFileId, metresPerPixel, canvasWidth: W, canvasHeight: H, northDeg });
      }
      if (shapesDirty) {
        latest = await savePlanShapes(
          brief.id,
          shapes.map(({ kind, label, points, radiusM }) => ({ kind, label, points, radiusM })),
        );
      }
      if (latest) {
        setShapes(latest.shapes);
        setMetresPerPixel(latest.metresPerPixel);
        setBaseFileId(latest.baseFileId);
      }
      setScaleDirty(false);
      setShapesDirty(false);
      setMessage("Plan saved.");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSaving(false);
    }
  }

  const fmtM = (value: number) => `${value.toFixed(1)} m`;
  const perimeter = boundary && metresPerPixel !== null ? pathLength(boundary.points, true) * metresPerPixel : null;
  const boundaryArea = boundary && metresPerPixel !== null ? polygonArea(boundary.points) * metresPerPixel ** 2 : null;
  const k = 1 / view.zoom; // keeps labels and strokes the same size on screen at any zoom
  const labelSize = 13 * k;

  const drawing = tool !== "select" && tool !== "scale" && tool !== "tree";
  const mapCursor = tool === "select" ? "grab" : "crosshair";
  const baseUrl = baseFileId ? siteFileUrl(brief.id, baseFileId) : null;

  return (
    <section className="plan-screen" aria-label="Plan">
      <div
        ref={containerRef}
        className="plan-map"
        style={{ cursor: mapCursor }}
        onPointerDown={handlePointerDown}
        onClick={handleBackgroundClick}
      >
        <svg className="plan-svg" width="100%" height="100%" role="img" aria-label="Site plan">
          <g transform={`translate(${view.tx} ${view.ty}) scale(${view.zoom})`}>
            {baseImage && baseUrl && <image href={baseUrl} x={0} y={0} width={W} height={H} />}

            {shapes.map((shape) => {
              const c = centre(shape.points);
              const isSelected = shape.id === selectedId;
              const strokeW = isSelected ? 3 : 2;
              const selectStroke = isSelected ? "#2f6b3a" : "#1d2a1f";
              return (
                <g
                  key={shape.id}
                  onPointerDown={(e) => startMove(e, shape)}
                  onClick={(e) => {
                    if (tool !== "select") return; // while drawing, the click adds a corner on the map
                    e.stopPropagation();
                    if (suppressClick.current) {
                      suppressClick.current = false; // the press was a move, not a click
                      return;
                    }
                    setSelectedId(shape.id);
                  }}
                  style={{ cursor: tool === "select" ? (MOVABLE.includes(shape.kind) ? "move" : "pointer") : undefined }}
                >
                  {shape.kind === "tree" ? (
                    <>
                      <circle
                        cx={shape.points[0][0]}
                        cy={shape.points[0][1]}
                        r={metresPerPixel !== null && shape.radiusM ? shape.radiusM / metresPerPixel : 4 * k}
                        fill={FILL.tree}
                        fillOpacity={0.5}
                        stroke={selectStroke}
                        strokeWidth={strokeW}
                        vectorEffect="non-scaling-stroke"
                        pointerEvents="all"
                      />
                      <text x={c[0]} y={c[1] + labelSize * 1.2} fontSize={labelSize} textAnchor="middle" className="plan-label">
                        {shape.radiusM ? `Ø ${(shape.radiusM * 2).toFixed(1)} m` : ""}
                        {shape.label && ` ${shape.label}`}
                      </text>
                    </>
                  ) : (
                    <>
                      <polygon
                        points={toSvg(shape.points)}
                        fill={FILL[shape.kind]}
                        fillOpacity={shape.kind === "boundary" ? 0 : 0.55}
                        stroke={selectStroke}
                        strokeWidth={strokeW}
                        vectorEffect="non-scaling-stroke"
                        pointerEvents="all"
                      />
                      {shape.kind === "boundary" && metresPerPixel !== null &&
                        shape.points.map((p, i) => {
                          const q = shape.points[(i + 1) % shape.points.length];
                          return (
                            <text key={i} x={(p[0] + q[0]) / 2} y={(p[1] + q[1]) / 2} fontSize={labelSize * 0.9} className="plan-length">
                              {fmtM(Math.hypot(q[0] - p[0], q[1] - p[1]) * metresPerPixel)}
                            </text>
                          );
                        })}
                      <text x={c[0]} y={c[1]} fontSize={labelSize} textAnchor="middle" className="plan-label">
                        {shape.label}
                        {shape.kind !== "boundary" && metresPerPixel !== null &&
                          ` · ${(polygonArea(shape.points) * metresPerPixel ** 2).toFixed(1)} m²`}
                      </text>
                    </>
                  )}
                </g>
              );
            })}

            {drawPoints.length > 0 && (
              <g>
                <polyline points={toSvg(drawPoints)} fill="none" stroke="#2f6b3a" strokeWidth={2} strokeDasharray={`${6 * k} ${4 * k}`} vectorEffect="non-scaling-stroke" />
                {drawPoints.map((p, i) => (
                  <circle key={i} cx={p[0]} cy={p[1]} r={4 * k} fill="#2f6b3a" />
                ))}
              </g>
            )}

            {scalePoints.length > 0 && (
              <g>
                {scalePoints.length === 2 && (
                  <line x1={scalePoints[0][0]} y1={scalePoints[0][1]} x2={scalePoints[1][0]} y2={scalePoints[1][1]} stroke="#b4442c" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                )}
                {scalePoints.map((p, i) => (
                  <circle key={i} cx={p[0]} cy={p[1]} r={5 * k} fill="#b4442c" />
                ))}
              </g>
            )}
          </g>
        </svg>
      </div>

      <div className="plan-top-left card">
        <div className="plan-title">
          <strong>{displayName(brief)}</strong>
          {unsaved && <span className="muted small">Unsaved changes</span>}
          {message && <span className="muted small" role="status">{message}</span>}
        </div>
        <div className="plan-title-actions">
          <button type="button" className="secondary" onClick={onBack}>
            Back to overview
          </button>
          <button type="button" onClick={() => void handleSave()} disabled={!unsaved || saving || loading}>
            {saving ? "Saving…" : "Save plan"}
          </button>
        </div>
      </div>

      <aside className={`plan-list card ${listOpen ? "open" : "closed"}`} aria-label="Traced items">
        <button
          type="button"
          className="plan-list-toggle"
          aria-expanded={listOpen}
          onClick={() => setListOpen(!listOpen)}
        >
          <span>Traced items ({shapes.length})</span>
          <span aria-hidden="true">{listOpen ? "▾" : "▸"}</span>
        </button>
        {listOpen && (
          <ul className="plan-list-rows">
            {shapes.map((shape) => (
              <li key={shape.id} className={shape.id === selectedId ? "selected" : undefined}>
                <input
                  type="text"
                  maxLength={80}
                  aria-label={`Name of ${KIND_LABELS[shape.kind].toLowerCase()}`}
                  placeholder={KIND_LABELS[shape.kind]}
                  value={shape.label}
                  onFocus={() => setSelectedId(shape.id)}
                  onChange={(e) => updateShape(shape.id, { label: e.target.value })}
                />
                <span className="muted small plan-list-kind">{KIND_LABELS[shape.kind]}</span>
                <button type="button" className="plan-icon" aria-label={`Delete ${shape.label || KIND_LABELS[shape.kind]}`} onClick={() => removeShape(shape.id)}>
                  <TrashIcon />
                </button>
              </li>
            ))}
            {shapes.length === 0 && <li className="muted small">Nothing traced yet.</li>}
          </ul>
        )}
      </aside>

      <div className="plan-zoom card" aria-label="Zoom">
        <button
          type="button"
          className="plan-icon"
          aria-label="North direction"
          title="North direction"
          aria-expanded={compassOpen}
          onClick={() => setCompassOpen(!compassOpen)}
        >
          <CompassIcon degrees={northDeg} />
        </button>
        <button type="button" className="plan-icon" onClick={() => zoomBy(1 / 1.25)} aria-label="Zoom out">
          <MinusIcon />
        </button>
        <span className="plan-zoom-value">{Math.round(view.zoom * 100)}%</span>
        <button type="button" className="plan-icon" onClick={() => zoomBy(1.25)} aria-label="Zoom in">
          <PlusIcon />
        </button>
        <button type="button" className="plan-text-btn" onClick={fit}>
          Fit
        </button>
      </div>

      {compassOpen && (
        <div className="plan-compass-pop card">
          <CompassDial degrees={northDeg} onChange={changeNorth} />
          <label className="plan-field">
            North, degrees from the top of the plan
            <input
              type="number"
              min={0}
              max={359}
              value={northDeg}
              onChange={(e) => changeNorth(Number(e.target.value) || 0)}
            />
          </label>
        </div>
      )}

      {error && (
        <p className="error plan-error" role="alert">
          {error}
        </p>
      )}

      <aside className="plan-inspector card">
        {tool === "scale" && (
          <>
            <h3>Scale</h3>
            <p className="small">Points marked: {scalePoints.length} of 2</p>
            {scalePoints.length === 2 && (
              <div className="plan-row">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Distance in metres"
                  aria-label="Real distance between the two points, in metres"
                  value={scaleDistance}
                  onChange={(e) => setScaleDistance(e.target.value)}
                />
                <button type="button" onClick={applyScale}>Apply</button>
              </div>
            )}
            <button type="button" className="secondary" onClick={cancelScale}>Cancel</button>
          </>
        )}

        {tool === "tree" && (
          <>
            <h3>Tree</h3>
            <label className="plan-field">
              Crown diameter (m)
              <input
                type="text"
                inputMode="decimal"
                value={treeDiameter}
                onChange={(e) => setTreeDiameter(e.target.value)}
              />
            </label>
            {metresPerPixel === null && <p className="muted small">Set the scale first.</p>}
          </>
        )}

        {drawing && (
          <>
            <h3>{KIND_LABELS[tool as AreaKind]}</h3>
            <label className="plan-field">
              Name
              <input type="text" maxLength={80} value={drawName} onChange={(e) => setDrawName(e.target.value)} placeholder={KIND_LABELS[tool as AreaKind]} />
            </label>
            <p className="small">Corners: {drawPoints.length}</p>
            <div className="plan-row">
              <button type="button" onClick={finishShape} disabled={drawPoints.length < 3}>
                <CheckIcon /> Finish
              </button>
              <button type="button" className="secondary" onClick={() => setDrawPoints(drawPoints.slice(0, -1))} disabled={drawPoints.length === 0}>
                <UndoIcon /> Undo
              </button>
              <button type="button" className="secondary" onClick={cancelDrawing} disabled={drawPoints.length === 0}>
                <CloseIcon /> Clear
              </button>
            </div>
          </>
        )}

        {selected && tool === "select" && (
          <>
            <h3>{KIND_LABELS[selected.kind]}</h3>
            <label className="plan-field">
              Name
              <input
                type="text"
                maxLength={80}
                value={selected.label}
                onChange={(e) => updateSelected({ label: e.target.value })}
              />
            </label>
            {selected.kind === "tree" ? (
              <label className="plan-field">
                Crown diameter (m)
                <input
                  type="text"
                  inputMode="decimal"
                  defaultValue={selected.radiusM ? (selected.radiusM * 2).toFixed(1) : ""}
                  key={`${selected.id}-${selected.radiusM}`}
                  onBlur={(e) => setCrownDiameter(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") setCrownDiameter((e.target as HTMLInputElement).value);
                  }}
                />
              </label>
            ) : (
              <p className="small muted">
                {selected.kind === "boundary"
                  ? `Perimeter ${perimeter !== null ? fmtM(perimeter) : "–"} · area ${boundaryArea !== null ? `${boundaryArea.toFixed(0)} m²` : "–"}`
                  : metresPerPixel !== null
                    ? `Area ${(polygonArea(selected.points) * metresPerPixel ** 2).toFixed(1)} m²`
                    : "No scale yet"}
              </p>
            )}
            <button type="button" className="secondary" onClick={() => removeShape(selected.id)}>
              <TrashIcon /> Delete
            </button>
          </>
        )}

        {!drawing && tool === "select" && !selected && (
          <>
            <h3>Base sketch</h3>
            {imageFiles.length === 0 && !baseFileId && <p className="muted small">No sketch.</p>}
            {imageFiles.length > 0 && (
              <select aria-label="Base sketch" value={baseFileId ?? ""} onChange={(e) => chooseBase(e.target.value)}>
                {imageFiles.map((file) => (
                  <option key={file.id} value={file.id}>
                    {file.fileName}
                  </option>
                ))}
              </select>
            )}
            {baseFileId && (
              <div className="plan-row">
                {!confirmDelete ? (
                  <button type="button" className="secondary" onClick={() => setConfirmDelete(true)}>
                    <TrashIcon /> Delete sketch
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={() => void deleteSketch()} disabled={saving}>
                      Confirm delete
                    </button>
                    <button type="button" className="secondary" onClick={() => setConfirmDelete(false)}>
                      Keep
                    </button>
                  </>
                )}
              </div>
            )}

            <h3>Scale</h3>
            <p className="small muted">
              {metresPerPixel === null ? "Not set." : `1 pixel = ${metresPerPixel.toFixed(3)} m`}
            </p>

            <h3>Fence</h3>
            <p className="small muted">
              {boundary && perimeter !== null
                ? `Perimeter ${fmtM(perimeter)} · area ${boundaryArea !== null ? `${boundaryArea.toFixed(0)} m²` : "–"}`
                : boundary
                  ? "Set the scale to see metres."
                  : "No fence yet."}
            </p>

          </>
        )}
      </aside>

      <nav className="plan-toolbar" aria-label="Plan tools">
        <ToolButton active={tool === "select"} label="Select and move (V)" onClick={() => chooseTool("select")}>
          <HandIcon />
        </ToolButton>
        <ToolButton active={tool === "scale"} label="Set scale" onClick={() => chooseTool("scale")}>
          <RulerIcon />
        </ToolButton>
        <ToolButton active={tool === "tree"} label="Tree" onClick={() => chooseTool("tree")}>
          <TreeIcon />
        </ToolButton>
        <span className="plan-divider" />
        {AREA_TOOLS.map(({ tool: t, icon: Icon }) => (
          <ToolButton key={t} active={tool === t} label={KIND_LABELS[t]} onClick={() => chooseTool(t)}>
            <Icon />
          </ToolButton>
        ))}
      </nav>
    </section>
  );
}

// The compass icon: its needle turns to show where north is on the plan.
function CompassIcon({ degrees }: { degrees: number }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <g transform={`rotate(${degrees} 12 12)`}>
        <path d="M12 4 L14.5 12 L12 12 L9.5 12 Z" fill="#b4442c" />
        <path d="M12 20 L14.5 12 L9.5 12 Z" fill="currentColor" />
      </g>
    </svg>
  );
}

// A dial to set north: drag around it, or type the degrees.
function CompassDial({ degrees, onChange }: { degrees: number; onChange: (degrees: number) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  function angleFrom(event: ReactPointerEvent<SVGSVGElement>): number {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return degrees;
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    return (Math.atan2(dx, -dy) * 180) / Math.PI; // 0 is up, clockwise
  }
  return (
    <svg
      ref={ref}
      width="140"
      height="140"
      viewBox="-50 -50 100 100"
      className="plan-dial"
      role="slider"
      aria-label="North direction"
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={degrees}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        onChange(angleFrom(e));
      }}
      onPointerMove={(e) => {
        if (e.buttons === 1) onChange(angleFrom(e));
      }}
    >
      <circle r="44" fill="#ffffff" stroke="#c4cdbf" strokeWidth="2" />
      <text y="-30" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1d2a1f">N</text>
      <g transform={`rotate(${degrees})`}>
        <path d="M0 -34 L8 0 L-8 0 Z" fill="#b4442c" />
        <path d="M0 34 L8 0 L-8 0 Z" fill="#9aa29a" />
      </g>
    </svg>
  );
}

function ToolButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className={`plan-tool ${active ? "active" : ""}`} aria-label={label} title={label} aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}

import { useEffect, useMemo, useRef, useState, type ComponentType, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  deleteSiteFile,
  getPlan,
  getSite,
  getStyles,
  savePlanScale,
  savePlanShapes,
  siteFileUrl,
  type Brief,
  type Plan,
  type PlanColour,
  type PlanLight,
  type PlanShape,
  type PlanShapeKind,
  type PlanTexture,
  type Site,
} from "./api";
import { displayName } from "./constants";
import {
  BedIcon,
  CheckIcon,
  CircleIcon,
  CloseIcon,
  EntranceIcon,
  FenceIcon,
  GarageIcon,
  HandIcon,
  LawnIcon,
  HouseIcon,
  MinusIcon,
  OtherIcon,
  PatioIcon,
  PathIcon,
  PlusIcon,
  RulerIcon,
  TrashIcon,
  TreeIcon,
  UndoIcon,
} from "./PlanIcons";
import { PlanTopBar, type SaveState } from "./PlanTopBar";
import { SunPanel } from "./SunPanel";
import { suggestLayout, type Layout, type SuggestedShape } from "./layoutSuggestions";
import "./plan.css";

type Point = [number, number];
type AreaKind = Exclude<PlanShapeKind, "tree">;
type Tool = "select" | "scale" | "tree" | "circle" | "entrance" | AreaKind;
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
  path: "Path",
  entrance: "Entrance",
  lawn: "Lawn",
};

const AREA_TOOLS: { tool: AreaKind; icon: ComponentType }[] = [
  { tool: "boundary", icon: FenceIcon },
  { tool: "building", icon: HouseIcon },
  { tool: "patio", icon: PatioIcon },
  { tool: "garage", icon: GarageIcon },
  { tool: "bed", icon: BedIcon },
  { tool: "path", icon: PathIcon },
  { tool: "lawn", icon: LawnIcon },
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
  path: "#c9b58a",
  entrance: "#ffffff",
  lawn: "#b8dc9c",
};

// Obstacles that can cast shadows get a height and a light setting.
const HEIGHT_KINDS: PlanShapeKind[] = ["boundary", "building", "patio", "garage", "tree", "other"];
const LIGHTS: { key: PlanLight; label: string }[] = [
  { key: "solid", label: "Solid" },
  { key: "open", label: "Open" },
  { key: "canopy", label: "Canopy" },
];
const isEntrance = (shape: PlanShape) => shape.kind === "entrance";
const isPath = (shape: PlanShape) => shape.kind === "path";
// Length of an open line through the points, in plan pixels.
const polylineLength = (points: Point[]) =>
  points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);

// Colours for "other" shapes: soft fills on the canvas, with the names used in the list and the database.
const COLOURS: { key: PlanColour; label: string; fill: string }[] = [
  { key: "green", label: "Green", fill: "#a9cf9e" },
  { key: "blue", label: "Blue", fill: "#a9c8e4" },
  { key: "red", label: "Red", fill: "#e3a59c" },
  { key: "yellow", label: "Yellow", fill: "#f0e0a0" },
  { key: "purple", label: "Purple", fill: "#c7b3dc" },
];
const COLOUR_FILL = Object.fromEntries(COLOURS.map((c) => [c.key, c.fill])) as Record<PlanColour, string>;

// A lawn or path with a texture is filled with its pattern; otherwise with its plain colour.
const fillOf = (shape: PlanShape): string => (shape.texture !== "none" ? `url(#plan-texture-${shape.texture})` : shapeFill(shape));

// The fill of a shape on the canvas: its chosen colour, or the default for its kind.
const shapeFill = (shape: PlanShape): string => {
  if (shape.colour) return COLOUR_FILL[shape.colour];
  return isRound(shape) ? FILL.tree : FILL[shape.kind];
};

const DEFAULT_CANVAS = { w: 1600, h: 1000 };
const MIN_ZOOM = 0.02;
const MAX_ZOOM = 20;
const DRAG_THRESHOLD = 4;
// Shapes that can be dragged to a new place in select mode.
const MOVABLE: PlanShapeKind[] = ["tree", "bed", "entrance"];
// Trees and circles are round: placed by their centre and sized in metres.
const isRound = (shape: PlanShape) => shape.kind === "tree" || shape.circle;
const isMovable = (shape: PlanShape) => MOVABLE.includes(shape.kind) || shape.circle;
// Changes are saved this long after the last one. Edits to the same thing within 1.5 s are one undo step.
const AUTOSAVE_DELAY_MS = 2000;
const COALESCE_MS = 1500;
// The list row colour: the same colour as the shape on the canvas (lightly tinted), white for a boundary.
const rowFill = (shape: PlanShape) => {
  const fill = shapeFill(shape);
  return fill === "none" ? "#ffffff" : `${fill}8c`;
};
// Clicking within this many screen pixels of the first corner closes the shape.
const CLOSE_SNAP_PX = 12;
const HISTORY_LIMIT = 50;

// What Undo brings back: the traced shapes, the scale and the north direction.
interface Snapshot {
  shapes: PlanShape[];
  metresPerPixel: number | null;
  northDeg: number;
}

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

// A smooth curve through the points. Each segment becomes a cubic Bézier, so the curve passes through every point.
function curveSegments(points: Point[], closed: boolean): [Point, Point, Point, Point][] {
  const n = points.length;
  const at = (i: number): Point => points[closed ? (i + n) % n : Math.min(Math.max(i, 0), n - 1)];
  const segments: [Point, Point, Point, Point][] = [];
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    segments.push([p1, c1, c2, p2]);
  }
  return segments;
}

// The SVG path for a shape: straight edges, or smooth curves through the points.
export function shapePath(points: Point[], smooth: boolean, closed: boolean): string {
  if (!smooth) {
    return `M ${points.map((p) => p.join(" ")).join(" L ")}${closed ? " Z" : ""}`;
  }
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (const [, c1, c2, end] of curveSegments(points, closed)) {
    d += ` C ${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${end[0]} ${end[1]}`;
  }
  return closed ? `${d} Z` : d;
}

// Points along the outline, for lengths and areas. Curved shapes are sampled along their curves.
function outlineOf(points: Point[], smooth: boolean): Point[] {
  if (!smooth) return points;
  const steps = 16;
  const outline: Point[] = [];
  for (const [p0, c1, c2, p3] of curveSegments(points, true)) {
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const u = 1 - t;
      outline.push([
        u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p3[1],
      ]);
    }
  }
  return outline;
}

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
  // "plan" edits the traced shapes. "design" shows the suggested beds and paths on the same canvas.
  mode?: "plan" | "design";
  onBack: () => void;
  // Plan only: saves and moves on to the design step.
  onComplete?: () => void;
  // Design only: back to the plan.
  onOpenPlan?: () => void;
}

// The plan, full screen: the base sketch with the boundary, buildings, trees and other shapes drawn on it.
// In design mode the same canvas shows the suggested beds and paths, and the list and inspector show those instead.
export function PlanPage({ brief, mode = "plan", onBack, onComplete, onOpenPlan }: Props) {
  const designing = mode === "design";
  const [sunOpen, setSunOpen] = useState(false);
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
  const [drawCurved, setDrawCurved] = useState(false);
  const [drawWidth, setDrawWidth] = useState("1.2");
  const [drawColour, setDrawColour] = useState<PlanColour | null>(null);
  const [scalePoints, setScalePoints] = useState<Point[]>([]);
  const [scaleDistance, setScaleDistance] = useState("");
  const [treeDiameter, setTreeDiameter] = useState("6");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The shape whose corners can be dragged (entered by double-clicking it).
  const [editingId, setEditingId] = useState<string | null>(null);
  // Traced items list: the row being dragged and the row it would drop onto (list positions).
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const [northDeg, setNorthDeg] = useState(0);
  const [compassOpen, setCompassOpen] = useState(false);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const lastEditRef = useRef<{ key: string; at: number } | null>(null);

  const [view, setView] = useState<View>({ zoom: 1, tx: 0, ty: 0 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const fittedRef = useRef(false);
  const dragRef = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const [scaleDirty, setScaleDirty] = useState(false);
  const [shapesDirty, setShapesDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Design mode: the chosen styles, the suggested layout, and which suggestion is selected.
  const [styles, setStyles] = useState<string[]>([]);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [selectedSuggestion, setSelectedSuggestion] = useState<number | null>(null);
  const [suggestNote, setSuggestNote] = useState<string | null>(null);
  const selectedSug: SuggestedShape | null = layout && selectedSuggestion !== null ? layout.shapes[selectedSuggestion] ?? null : null;

  const imageFiles = useMemo(() => site?.files.filter((f) => f.mimeType.startsWith("image/")) ?? [], [site]);
  const W = canvas?.w ?? DEFAULT_CANVAS.w;
  const H = canvas?.h ?? DEFAULT_CANVAS.h;
  const selected = shapes.find((s) => s.id === selectedId) ?? null;
  const boundary = shapes.find((s) => s.kind === "boundary") ?? null;
  const unsaved = scaleDirty || shapesDirty;
  const scaleKey = JSON.stringify([baseFileId, metresPerPixel, W, H, northDeg]);
  // The latest state, read after a save finishes, so edits made during the save stay unsaved.
  const latestRef = useRef({ shapes, scaleKey });
  latestRef.current = { shapes, scaleKey };
  const saveState: SaveState = saving ? "saving" : saveFailed ? "failed" : unsaved ? "unsaved" : "saved";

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

  // The chosen styles decide the suggested layout in design mode.
  useEffect(() => {
    getStyles(brief.id)
      .then(setStyles)
      .catch(() => setStyles([]));
  }, [brief.id]);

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
    if (event.button !== 0 || tool !== "select" || designing || !isMovable(shape)) return;
    event.stopPropagation(); // the map must not pan when a shape is dragged
    const startX = event.clientX;
    const startY = event.clientY;
    const zoom = view.zoom;
    const origin = shape.points.map((p) => [p[0], p[1]] as Point);
    let moved = false;
    const onMove = (e: PointerEvent) => {
      const screenDx = e.clientX - startX;
      const screenDy = e.clientY - startY;
      if (!moved && Math.hypot(screenDx, screenDy) > DRAG_THRESHOLD) {
        moved = true;
        recordEdit();
      }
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

  // Moves a shape to a new position in the traced items list. The list shows the newest shape first,
  // and the last shape is drawn on top, so the list and the canvas stay in step.
  function reorderShape(id: string, listIndex: number) {
    const from = shapes.findIndex((s) => s.id === id);
    if (from < 0) return;
    const to = shapes.length - 1 - listIndex;
    if (to === from) return;
    recordEdit();
    setShapes((current) => {
      const next = current.slice();
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
    setShapesDirty(true);
  }

  // Drags one corner of a shape being edited.
  function startCornerDrag(event: ReactPointerEvent<SVGCircleElement>, shapeId: string, index: number) {
    if (event.button !== 0) return;
    event.stopPropagation(); // the map must not pan when a corner is dragged
    let moved = false;
    const onMove = (e: PointerEvent) => {
      const point = toPlan(e.clientX, e.clientY);
      if (!point) return;
      if (!moved) {
        moved = true;
        recordEdit();
      }
      setShapes((current) =>
        current.map((s) =>
          s.id === shapeId ? { ...s, points: s.points.map((p, i) => (i === index ? [round1(point[0]), round1(point[1])] as Point : p)) } : s,
        ),
      );
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (moved) setShapesDirty(true);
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

  function placeTree(point: Point, circle = false) {
    if (metresPerPixel === null) {
      setError("Set the scale first, so the crown can be drawn to its real size.");
      return;
    }
    const diameter = Number(treeDiameter.replace(",", "."));
    if (!Number.isFinite(diameter) || diameter <= 0 || diameter > 200) {
      setError("Enter the crown diameter in metres.");
      return;
    }
    const shape: PlanShape = {
      id: newId(),
      kind: circle ? "other" : "tree",
      label: "",
      points: [point],
      radiusM: diameter / 2,
      smooth: false,
      circle,
      colour: circle ? drawColour : null,
      heightM: null,
      texture: "none",
      light: null,
      widthM: null,
    };
    recordEdit();
    setShapes((current) => [...current, shape]);
    setShapesDirty(true);
    setError(null);
  }

  // An entrance is a single marker, so one click places it.
  function placeEntrance(point: Point) {
    const shape: PlanShape = {
      id: newId(),
      kind: "entrance",
      label: drawName.trim() || KIND_LABELS.entrance,
      points: [point],
      radiusM: null,
      smooth: false,
      circle: false,
      colour: null,
      heightM: null,
      texture: "none",
      light: null,
      widthM: null,
    };
    recordEdit();
    setShapes((current) => [...current, shape]);
    setShapesDirty(true);
    setDrawName("");
    setError(null);
  }

  function handleBackgroundClick(event: MouseEvent<HTMLDivElement>) {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (designing) {
      // In design mode the canvas only selects suggestions.
      setSelectedSuggestion(null);
      return;
    }
    const point = toPlan(event.clientX, event.clientY);
    if (!point) return;
    if (tool === "select") {
      setSelectedId(null);
      setEditingId(null);
    } else if (tool === "scale") {
      if (scalePoints.length < 2) setScalePoints([...scalePoints, point]);
    } else if (tool === "tree" || tool === "circle") {
      placeTree(point, tool === "circle");
    } else if (tool === "entrance") {
      placeEntrance(point);
    } else if (tool === "path") {
      // Paths are open lines: every click adds a point, and Finish or Enter ends the path.
      setDrawPoints([...drawPoints, point]);
    } else {
      const first = drawPoints[0];
      const snapRadius = CLOSE_SNAP_PX / view.zoom;
      if (drawPoints.length >= 3 && first && Math.hypot(point[0] - first[0], point[1] - first[1]) <= snapRadius) {
        finishShape();
      } else {
        setDrawPoints([...drawPoints, point]);
      }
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
    recordEdit();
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
    if (tool === "select" || tool === "scale" || tool === "tree" || tool === "circle" || tool === "entrance") return;
    const minPoints = tool === "path" ? 2 : 3;
    if (drawPoints.length < minPoints) {
      setError(tool === "path" ? "A path needs at least 2 points." : "A shape needs at least 3 corners.");
      return;
    }
    const width = Number(drawWidth.replace(",", "."));
    if (tool === "path" && (!Number.isFinite(width) || width <= 0 || width > 10)) {
      setError("Enter the path width in metres, up to 10.");
      return;
    }
    const kind = tool;
    const shape: PlanShape = {
      id: newId(),
      kind,
      label: drawName.trim() || KIND_LABELS[kind],
      points: drawPoints,
      radiusM: null,
      smooth: drawCurved,
      circle: false,
      colour: kind === "other" ? drawColour : null,
      heightM: null,
      texture: kind === "lawn" ? "grass" : "none",
      light: null,
      widthM: kind === "path" ? width : null,
    };
    // A plan has one fence (boundary), so drawing a new one replaces the old.
    recordEdit();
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
    setEditingId(null);
    setDrawPoints([]);
    setScalePoints([]);
    setTool(next);
  }

  // Keeps the state before an edit, so Undo can bring it back. Repeated edits of the same thing count as one.
  function recordEdit(key?: string) {
    const now = Date.now();
    const last = lastEditRef.current;
    lastEditRef.current = { key: key ?? "", at: now };
    if (key && last && last.key === key && now - last.at < COALESCE_MS) return;
    const snapshot: Snapshot = { shapes, metresPerPixel, northDeg };
    setHistory((current) => [...current.slice(-(HISTORY_LIMIT - 1)), snapshot]);
  }

  function undo() {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory((current) => current.slice(0, -1));
    setShapes(previous.shapes);
    setMetresPerPixel(previous.metresPerPixel);
    setNorthDeg(previous.northDeg);
    setShapesDirty(true);
    setScaleDirty(true);
    setSelectedId(null);
    setError(null);
    lastEditRef.current = null;
  }

  function removeShape(id: string) {
    recordEdit();
    setShapes((current) => current.filter((s) => s.id !== id));
    setShapesDirty(true);
    if (selectedId === id) setSelectedId(null);
  }

  function updateShape(id: string, changes: Partial<PlanShape>) {
    recordEdit(changes.label !== undefined ? `label:${id}` : undefined);
    setShapes((current) => current.map((s) => (s.id === id ? { ...s, ...changes } : s)));
    setShapesDirty(true);
  }

  function updateSelected(changes: Partial<PlanShape>) {
    if (selected) updateShape(selected.id, changes);
  }

  function setCrownDiameter(value: string) {
    if (!selected || !isRound(selected)) return;
    const diameter = Number(value.replace(",", "."));
    if (Number.isFinite(diameter) && diameter > 0 && diameter <= 200) {
      updateSelected({ radiusM: diameter / 2 });
    }
  }

  // Heights and widths typed by hand: an empty field clears the value, and anything out of range is ignored.
  function setSelectedNumber(field: "heightM" | "widthM", value: string, max: number) {
    if (!selected) return;
    if (value.trim() === "") {
      updateSelected({ [field]: null } as Partial<PlanShape>);
      return;
    }
    const n = Number(value.replace(",", "."));
    if (Number.isFinite(n) && n > 0 && n <= max) updateSelected({ [field]: n } as Partial<PlanShape>);
  }

  // Keyboard: Enter finishes a shape, Escape cancels, Backspace undoes a corner, Delete removes the selection.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA")) return;
      if ((event.key === "z" || event.key === "Z") && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        undo();
        return;
      }
      if (event.key === "Enter" && drawPoints.length >= (tool === "path" ? 2 : 3)) {
        event.preventDefault();
        finishShape();
      } else if ((event.key === "v" || event.key === "V") && !event.metaKey && !event.ctrlKey) {
        chooseTool("select");
      } else if (event.key === "Escape") {
        if (editingId) setEditingId(null);
        else if (drawPoints.length > 0) cancelDrawing();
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
    recordEdit("north");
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

  // Saves what has changed. Returns false if the save failed or is still running.
  // The local shapes are kept as they are, so the selection and any typing survive an autosave.
  async function save(): Promise<boolean> {
    if (loading || saving) return false;
    if (!unsaved) return true;
    setSaving(true);
    setSaveFailed(false);
    setError(null);
    try {
      if (scaleDirty) {
        await savePlanScale(brief.id, { baseFileId, metresPerPixel, canvasWidth: W, canvasHeight: H, northDeg });
      }
      if (shapesDirty) {
        await savePlanShapes(
          brief.id,
          shapes.map(({ kind, label, points, radiusM, smooth, circle, colour, heightM, light, widthM, texture }) => ({
            kind,
            label,
            points,
            radiusM,
            smooth,
            circle,
            colour,
            heightM,
            light,
            widthM,
            texture,
          })),
        );
      }
      // Only what was sent is marked saved. A change made during the save stays unsaved.
      if (latestRef.current.shapes === shapes) setShapesDirty(false);
      if (latestRef.current.scaleKey === scaleKey) setScaleDirty(false);
      return true;
    } catch (err) {
      setSaveFailed(true);
      setError(messageOf(err));
      return false;
    } finally {
      setSaving(false);
    }
  }

  // Going back to the setup saves first, and stays on the plan if the save fails.
  async function openSetup() {
    if (await save()) onBack();
  }

  // Saves the plan, then moves on to the design step.
  async function completePlan() {
    if (await save()) onComplete?.();
  }

  // The sun view reads the saved plan, so changes are saved before it opens.
  async function showSun() {
    if (await save()) setSunOpen(true);
  }

  // Design mode: works out beds and paths for the empty part of the plot, named in order.
  function suggest() {
    if (metresPerPixel === null) {
      setSuggestNote("Set the scale on the plan first.");
      return;
    }
    const result = suggestLayout(shapes, styles, metresPerPixel, brief.lifestyleTags);
    if (!result) {
      setLayout(null);
      setSuggestNote(styles.length === 0 ? "Choose a style in Setup first." : "Trace the boundary on the plan first.");
      return;
    }
    let beds = 0;
    let paths = 0;
    const named = result.shapes.map((s) => ({
      ...s,
      label: s.kind === "bed" ? `Bed ${++beds}` : s.kind === "path" ? `Path ${++paths}` : "Lawn",
    }));
    setLayout({ ...result, shapes: named });
    setSelectedSuggestion(null);
    setSuggestNote(
      named.length === 0
        ? "No space is free for beds on this plot."
        : result.hasEntrance
          ? null
          : "No entrance on the plan, so no paths are suggested.",
    );
  }

  function discardSuggestions() {
    setLayout(null);
    setSelectedSuggestion(null);
    setSuggestNote(null);
  }

  // Adds the suggestions to the traced shapes. The plan saves them with the next autosave.
  function addSuggestions() {
    if (!layout) return;
    recordEdit();
    const added: PlanShape[] = layout.shapes.map((s) => ({
      id: newId(),
      kind: s.kind,
      label: s.label,
      points: s.points,
      radiusM: null,
      smooth: s.smooth,
      circle: false,
      colour: null,
      heightM: null,
      texture: s.kind === "lawn" ? "grass" : s.kind === "path" ? "gravel" : "none",
      light: null,
      widthM: s.widthM,
    }));
    setShapes((current) => [...current, ...added]);
    setShapesDirty(true);
    discardSuggestions();
  }

  // Saves on its own shortly after a change. After a failed save it waits for the next change or a manual save.
  useEffect(() => {
    if (!unsaved || saving || loading || saveFailed) return;
    const timer = window.setTimeout(() => void save(), AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
    // save reads the current state, which is covered by these dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unsaved, saving, loading, saveFailed, shapes, metresPerPixel, northDeg, baseFileId, W, H]);

  // A new change clears an earlier failed save, so autosave tries again.
  useEffect(() => {
    setSaveFailed(false);
  }, [shapes, metresPerPixel, northDeg, baseFileId, W, H]);

  // Warn before the page closes with changes that are not saved yet.
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const fmtM = (value: number) => `${value.toFixed(1)} m`;
  const perimeter = boundary && metresPerPixel !== null ? pathLength(outlineOf(boundary.points, boundary.smooth), true) * metresPerPixel : null;
  const boundaryArea = boundary && metresPerPixel !== null ? polygonArea(outlineOf(boundary.points, boundary.smooth)) * metresPerPixel ** 2 : null;
  const k = 1 / view.zoom; // keeps labels and strokes the same size on screen at any zoom
  const labelSize = 13 * k;

  const drawing = tool !== "select" && tool !== "scale" && tool !== "tree" && tool !== "circle" && tool !== "entrance";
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
          <TextureDefs mpp={metresPerPixel} />
          <g transform={`translate(${view.tx} ${view.ty}) scale(${view.zoom})`}>
            {baseImage && baseUrl && <image href={baseUrl} x={0} y={0} width={W} height={H} />}

            {designing &&
              layout?.shapes.map((s, i) => {
                const isSel = selectedSuggestion === i;
                const pick = {
                  style: { cursor: "pointer" },
                  onClick: (e: MouseEvent<SVGGElement>) => {
                    e.stopPropagation();
                    setSelectedSuggestion(i);
                  },
                };
                if (s.kind === "path") {
                  return (
                    <g key={`sug-${i}`} {...pick}>
                      <path d={shapePath(s.points, s.smooth, false)} fill="none" stroke="transparent" strokeWidth={12 * k} pointerEvents="stroke" />
                      <path
                        d={shapePath(s.points, s.smooth, false)}
                        fill="none"
                        stroke={isSel ? "#2f6b3a" : FILL.path}
                        strokeWidth={metresPerPixel !== null && s.widthM ? s.widthM / metresPerPixel : 4 * k}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pointerEvents="none"
                      />
                    </g>
                  );
                }
                const c = centre(s.points);
                return (
                  <g key={`sug-${i}`} {...pick}>
                    <path
                      d={shapePath(s.points, s.smooth, true)}
                      fill={isSel ? "rgba(47, 107, 58, 0.45)" : "rgba(122, 165, 110, 0.4)"}
                      stroke={isSel ? "#2f6b3a" : "#4f6b4a"}
                      strokeWidth={2 * k}
                      strokeDasharray={`${6 * k} ${4 * k}`}
                    />
                    <text x={c[0]} y={c[1]} fontSize={labelSize} textAnchor="middle" className="plan-label" pointerEvents="none">
                      {s.label}
                    </text>
                  </g>
                );
              })}

            {shapes.map((shape) => {
              const c = centre(shape.points);
              const isSelected = shape.id === selectedId;
              const strokeW = isSelected ? 3 : 2;
              const selectStroke = isSelected ? "#2f6b3a" : "#1d2a1f";
              return (
                <g
                  key={shape.id}
                  onPointerDown={(e) => startMove(e, shape)}
                  onDoubleClick={(e) => {
                    if (tool !== "select" || designing || isRound(shape) || isEntrance(shape)) return;
                    e.stopPropagation();
                    setEditingId(shape.id);
                    setSelectedId(shape.id);
                  }}
                  onClick={(e) => {
                    if (tool !== "select" || designing) return; // while drawing, the click adds a corner on the map
                    e.stopPropagation();
                    if (suppressClick.current) {
                      suppressClick.current = false; // the press was a move, not a click
                      return;
                    }
                    setSelectedId(shape.id);
                  }}
                  style={{ cursor: tool === "select" ? (isMovable(shape) ? "move" : "pointer") : undefined }}
                >
                  {isEntrance(shape) ? (
                    <>
                      <circle
                        cx={shape.points[0][0]}
                        cy={shape.points[0][1]}
                        r={7 * k}
                        fill="#ffffff"
                        stroke={selectStroke}
                        strokeWidth={strokeW}
                        vectorEffect="non-scaling-stroke"
                        pointerEvents="all"
                      />
                      <text x={shape.points[0][0]} y={shape.points[0][1] - 11 * k} fontSize={labelSize} textAnchor="middle" className="plan-label">
                        {shape.label}
                      </text>
                    </>
                  ) : isPath(shape) ? (
                    <>
                      {/* A wide invisible line makes the path easy to click; the visible line shows its real width. */}
                      <path d={shapePath(shape.points, shape.smooth, false)} fill="none" stroke="transparent" strokeWidth={12 * k} pointerEvents="stroke" />
                      <path
                        d={shapePath(shape.points, shape.smooth, false)}
                        fill="none"
                        stroke={isSelected ? "#2f6b3a" : shape.texture !== "none" ? fillOf(shape) : FILL.path}
                        strokeWidth={metresPerPixel !== null && shape.widthM ? shape.widthM / metresPerPixel : 4 * k}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pointerEvents="none"
                      />
                      <text x={c[0]} y={c[1] - labelSize * 0.8} fontSize={labelSize} textAnchor="middle" className="plan-label">
                        {shape.label}
                        {shape.widthM ? ` · ${shape.widthM} m wide` : ""}
                      </text>
                    </>
                  ) : isRound(shape) ? (
                    <>
                      <circle
                        cx={shape.points[0][0]}
                        cy={shape.points[0][1]}
                        r={metresPerPixel !== null && shape.radiusM ? shape.radiusM / metresPerPixel : 4 * k}
                        fill={fillOf(shape)}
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
                      <path
                        d={shapePath(shape.points, shape.smooth, true)}
                        fill={fillOf(shape)}
                        fillOpacity={shape.kind === "boundary" ? 0 : 0.55}
                        stroke={selectStroke}
                        strokeWidth={strokeW}
                        vectorEffect="non-scaling-stroke"
                        pointerEvents="all"
                      />
                      {shape.kind === "boundary" && !shape.smooth && metresPerPixel !== null &&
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
                          ` · ${(polygonArea(outlineOf(shape.points, shape.smooth)) * metresPerPixel ** 2).toFixed(1)} m²`}
                      </text>
                    </>
                  )}
                </g>
              );
            })}

            {drawPoints.length > 0 && (
              <g>
                <path d={shapePath(drawPoints, drawCurved, false)} fill="none" stroke="#2f6b3a" strokeWidth={2} strokeDasharray={`${6 * k} ${4 * k}`} vectorEffect="non-scaling-stroke" />
                {drawPoints.map((p, i) => (
                  <circle key={i} cx={p[0]} cy={p[1]} r={4 * k} fill="#2f6b3a" />
                ))}
              </g>
            )}

            {(() => {
              const editing = shapes.find((s) => s.id === editingId);
              if (!editing || isRound(editing) || isEntrance(editing)) return null;
              return (
                <g>
                  {editing.points.map((p, i) => (
                    <circle
                      key={i}
                      cx={p[0]}
                      cy={p[1]}
                      r={6 * k}
                      fill="#ffffff"
                      stroke="#2f6b3a"
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                      style={{ cursor: "move" }}
                      onPointerDown={(e) => startCornerDrag(e, editing.id, i)}
                    />
                  ))}
                </g>
              );
            })()}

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

      <PlanTopBar
        title={displayName(brief)}
        saveState={saveState}
        canSave={!loading && !saving && (unsaved || saveFailed)}
        canUndo={history.length > 0 && !saving}
        onSave={() => void save()}
        onUndo={undo}
        onOpenSetup={() => void openSetup()}
        onComplete={designing ? undefined : () => void completePlan()}
        onOpenPlan={designing && onOpenPlan ? onOpenPlan : undefined}
        current={designing ? 3 : 2}
      >
        <button type="button" className="plan-icon" aria-label="Sun and shadow" title="Sun and shadow" onClick={() => void showSun()}>
          <SunIcon />
        </button>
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
      </PlanTopBar>
      {sunOpen && <SunPanel brief={brief} onClose={() => setSunOpen(false)} />}

      {!designing && (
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
          <ul className="plan-list-rows" onDragOver={(e) => e.preventDefault()}>
            {[...shapes].reverse().map((shape, listIndex) => (
              <li
                key={shape.id}
                draggable
                style={{ background: rowFill(shape) }}
                className={[
                  "plan-row-item",
                  shape.id === selectedId ? "selected" : "",
                  shape.id === dragId ? "dragging" : "",
                  dropIndex === listIndex && dragId !== shape.id ? "drop-target" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onDragStart={(e) => {
                  setDragId(shape.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", shape.id); // Firefox needs data to start a drag
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dropIndex !== listIndex) setDropIndex(listIndex);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragId) reorderShape(dragId, listIndex);
                  setDragId(null);
                  setDropIndex(null);
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setDropIndex(null);
                }}
              >
                <span className="plan-row-grip" aria-hidden="true">
                  <svg width="10" height="16" viewBox="0 0 10 16">
                    {[3, 8, 13].map((y) => (
                      <g key={y}>
                        <circle cx="2.5" cy={y} r="1.4" fill="currentColor" />
                        <circle cx="7.5" cy={y} r="1.4" fill="currentColor" />
                      </g>
                    ))}
                  </svg>
                </span>
                <input
                  type="text"
                  maxLength={80}
                  aria-label={`Name of ${KIND_LABELS[shape.kind].toLowerCase()}`}
                  placeholder={KIND_LABELS[shape.kind]}
                  value={shape.label}
                  onFocus={() => setSelectedId(shape.id)}
                  onChange={(e) => updateShape(shape.id, { label: e.target.value })}
                />
                <span className="plan-list-kind">{shape.circle ? "Circle" : KIND_LABELS[shape.kind]}</span>
                <button type="button" className="plan-icon" aria-label={`Delete ${shape.label || KIND_LABELS[shape.kind]}`} onClick={() => removeShape(shape.id)}>
                  <TrashIcon />
                </button>
              </li>
            ))}
            {shapes.length === 0 && <li className="muted small">Nothing traced yet.</li>}
          </ul>
        )}
      </aside>
      )}

      {designing && (
        <aside className={`plan-list card ${listOpen ? "open" : "closed"}`} aria-label="Suggested beds and paths">
          <button type="button" className="plan-list-toggle" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>
            <span>Suggested beds and paths{layout ? ` (${layout.shapes.length})` : ""}</span>
            <span aria-hidden="true">{listOpen ? "▾" : "▸"}</span>
          </button>
          {listOpen && (
            <>
              <div className="plan-row">
                <button type="button" onClick={suggest}>
                  Suggest
                </button>
                {layout && layout.shapes.length > 0 && (
                  <>
                    <button type="button" onClick={addSuggestions}>
                      Add to plan
                    </button>
                    <button type="button" className="secondary" onClick={discardSuggestions}>
                      Discard
                    </button>
                  </>
                )}
              </div>
              {suggestNote && <p className="small muted">{suggestNote}</p>}
              {layout && (
                <ul className="plan-list-rows">
                  {layout.shapes.map((s, i) => (
                    <li
                      key={`row-${i}`}
                      className={`plan-row-item ${selectedSuggestion === i ? "selected" : ""}`}
                      style={{ background: `${FILL[s.kind]}8c` }}
                    >
                      <button
                        type="button"
                        className="plan-list-pick"
                        aria-pressed={selectedSuggestion === i}
                        onClick={() => setSelectedSuggestion(i)}
                      >
                        {s.label}
                      </button>
                      <span className="plan-list-kind">{s.kind === "bed" ? "Bed" : s.kind === "path" ? "Path" : "Lawn"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </aside>
      )}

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

      {(!designing || selectedSug) && (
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

        {(tool === "tree" || tool === "circle") && (
          <>
            <h3>{tool === "circle" ? "Circle" : "Tree"}</h3>
            <label className="plan-field">
              {tool === "circle" ? "Diameter (m)" : "Crown diameter (m)"}
              <input
                type="text"
                inputMode="decimal"
                value={treeDiameter}
                onChange={(e) => setTreeDiameter(e.target.value)}
              />
            </label>
            {tool === "circle" && <ColourPicker value={drawColour} onChange={setDrawColour} />}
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
            <p className="small">{tool === "path" ? "Points" : "Corners"}: {drawPoints.length}</p>
            {tool === "path" && (
              <label className="plan-field">
                Width (m)
                <input type="text" inputMode="decimal" value={drawWidth} onChange={(e) => setDrawWidth(e.target.value)} />
              </label>
            )}
            <EdgeToggle curved={drawCurved} onChange={setDrawCurved} />
            {tool === "other" && <ColourPicker value={drawColour} onChange={setDrawColour} />}
            <div className="plan-row">
              <button type="button" className="plan-action" onClick={finishShape} disabled={drawPoints.length < (tool === "path" ? 2 : 3)}>
                <CheckIcon /> Finish
              </button>
              <button type="button" className="plan-action secondary" onClick={() => setDrawPoints(drawPoints.slice(0, -1))} disabled={drawPoints.length === 0}>
                <UndoIcon /> Undo
              </button>
              <button type="button" className="plan-action secondary" onClick={cancelDrawing} disabled={drawPoints.length === 0}>
                <CloseIcon /> Clear
              </button>
            </div>
          </>
        )}

        {selected && tool === "select" && (
          <>
            <h3>{selected.circle ? "Circle" : KIND_LABELS[selected.kind]}</h3>
            <label className="plan-field">
              Name
              <input
                type="text"
                maxLength={80}
                value={selected.label}
                onChange={(e) => updateSelected({ label: e.target.value })}
              />
            </label>
            {isRound(selected) ? (
              <label className="plan-field">
                {selected.kind === "tree" ? "Crown diameter (m)" : "Diameter (m)"}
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
            ) : isEntrance(selected) ? null : (
              <p className="small muted">
                {isPath(selected)
                  ? `Length ${metresPerPixel !== null ? fmtM(polylineLength(selected.points) * metresPerPixel) : "–"}`
                  : selected.kind === "boundary"
                  ? `Perimeter ${perimeter !== null ? fmtM(perimeter) : "–"} · area ${boundaryArea !== null ? `${boundaryArea.toFixed(0)} m²` : "–"}`
                  : metresPerPixel !== null
                    ? `Area ${(polygonArea(outlineOf(selected.points, selected.smooth)) * metresPerPixel ** 2).toFixed(1)} m²`
                    : "No scale yet"}
              </p>
            )}
            {isPath(selected) && (
              <label className="plan-field">
                Width (m)
                <input
                  type="text"
                  inputMode="decimal"
                  defaultValue={selected.widthM ?? ""}
                  key={`w-${selected.id}-${selected.widthM}`}
                  onBlur={(e) => setSelectedNumber("widthM", e.target.value, 10)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") setSelectedNumber("widthM", (e.target as HTMLInputElement).value, 10);
                  }}
                />
              </label>
            )}
            {HEIGHT_KINDS.includes(selected.kind) && (
              <>
                <label className="plan-field">
                  Height (m)
                  <input
                    type="text"
                    inputMode="decimal"
                    defaultValue={selected.heightM ?? ""}
                    key={`h-${selected.id}-${selected.heightM}`}
                    onBlur={(e) => setSelectedNumber("heightM", e.target.value, 100)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") setSelectedNumber("heightM", (e.target as HTMLInputElement).value, 100);
                    }}
                  />
                </label>
                <LightToggle value={selected.light} onChange={(light) => updateSelected({ light })} />
              </>
            )}
            {(isPath(selected) || selected.kind === "lawn") && (
              <TextureToggle
                value={selected.texture}
                options={selected.kind === "lawn" ? ["none", "grass"] : ["none", "brick", "stone", "gravel"]}
                onChange={(texture) => updateSelected({ texture })}
              />
            )}
            {selected.kind === "other" && (
              <ColourPicker value={selected.colour} onChange={(colour) => updateSelected({ colour })} />
            )}
            {!isRound(selected) && !isEntrance(selected) && (
              <EdgeToggle curved={selected.smooth} onChange={(smooth) => updateSelected({ smooth })} />
            )}
            <button type="button" className="secondary" onClick={() => removeShape(selected.id)}>
              <TrashIcon /> Delete
            </button>
          </>
        )}

        {!drawing && tool === "select" && !selected && !designing && (
          <>
            <h3>Base sketch</h3>
            {message && <p className="small muted" role="status">{message}</p>}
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
        {designing && selectedSug && (
          <>
            <h3>{selectedSug.label}</h3>
            {metresPerPixel === null ? (
              <p className="small muted">Set the scale on the plan to see the size.</p>
            ) : (
              sizeLines(selectedSug, metresPerPixel).map((line) => (
                <p key={line} className="small">
                  {line}
                </p>
              ))
            )}
          </>
        )}
      </aside>
      )}

      {!designing && (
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
        <ToolButton active={tool === "entrance"} label="Entrance" onClick={() => chooseTool("entrance")}>
          <EntranceIcon />
        </ToolButton>
        <span className="plan-divider" />
        {AREA_TOOLS.map(({ tool: t, icon: Icon }) => (
          <ToolButton key={t} active={tool === t} label={KIND_LABELS[t]} onClick={() => chooseTool(t)}>
            <Icon />
          </ToolButton>
        ))}
        <ToolButton active={tool === "circle"} label="Circle" onClick={() => chooseTool("circle")}>
          <CircleIcon />
        </ToolButton>
      </nav>
      )}
    </section>
  );
}

// The size of a suggested bed or path, in metres, as lines of text.
function sizeLines(shape: SuggestedShape, metresPerPixel: number): string[] {
  if (shape.kind === "path") {
    return [
      `Length ${(polylineLength(shape.points) * metresPerPixel).toFixed(1)} m`,
      `Width ${(shape.widthM ?? 0).toFixed(1)} m`,
    ];
  }
  const xs = shape.points.map((p) => p[0]);
  const ys = shape.points.map((p) => p[1]);
  const width = (Math.max(...xs) - Math.min(...xs)) * metresPerPixel;
  const height = (Math.max(...ys) - Math.min(...ys)) * metresPerPixel;
  const area = polygonArea(outlineOf(shape.points, shape.smooth)) * metresPerPixel ** 2;
  return [`${width.toFixed(1)} m × ${height.toFixed(1)} m`, `Area ${area.toFixed(1)} m²`];
}

// The sun icon: opens the sun and shadow view.
function SunIcon() {
  const rays = [0, 45, 90, 135, 180, 225, 270, 315];
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" fill="#f2b233" stroke="currentColor" strokeWidth="1.5" />
      {rays.map((angle) => (
        <line key={angle} x1="12" y1="2.5" x2="12" y2="5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" transform={`rotate(${angle} 12 12)`} />
      ))}
    </svg>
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

// Five soft colours for an "other" shape. Clicking the chosen colour again clears it.
function ColourPicker({ value, onChange }: { value: PlanColour | null; onChange: (colour: PlanColour | null) => void }) {
  return (
    <div className="plan-colours" role="group" aria-label="Colour">
      <span className="small muted">Colour</span>
      <div className="plan-swatches">
        {COLOURS.map((c) => (
          <button
            key={c.key}
            type="button"
            className={`plan-swatch${value === c.key ? " on" : ""}`}
            style={{ background: c.fill }}
            aria-label={c.label}
            aria-pressed={value === c.key}
            title={c.label}
            onClick={() => onChange(value === c.key ? null : c.key)}
          />
        ))}
      </div>
    </div>
  );
}

// Straight or curved edges for an area shape.
function EdgeToggle({ curved, onChange }: { curved: boolean; onChange: (curved: boolean) => void }) {
  return (
    <div className="plan-edge-toggle">
      <span className="small muted">Edges</span>
      <div className="plan-segment" role="group" aria-label="Edge style">
        <button type="button" className={!curved ? "on" : ""} aria-pressed={!curved} onClick={() => onChange(false)}>
          Straight
        </button>
        <button type="button" className={curved ? "on" : ""} aria-pressed={curved} onClick={() => onChange(true)}>
          Curved
        </button>
      </div>
    </div>
  );
}

// How much light an obstacle lets through. Nothing is selected until one is chosen.
function LightToggle({ value, onChange }: { value: PlanLight | null; onChange: (light: PlanLight) => void }) {
  return (
    <div className="plan-edge-toggle">
      <span className="small muted">Light</span>
      <div className="plan-segment" role="group" aria-label="Light through the object">
        {LIGHTS.map((option) => (
          <button
            key={option.key}
            type="button"
            className={value === option.key ? "on" : ""}
            aria-pressed={value === option.key}
            onClick={() => onChange(option.key)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const TEXTURE_LABELS: Record<PlanTexture, string> = { none: "Plain", grass: "Grass", brick: "Brick", stone: "Stone", gravel: "Gravel" };

// Chooses the surface of a lawn or path from the options given.
function TextureToggle({ value, options, onChange }: { value: PlanTexture; options: PlanTexture[]; onChange: (texture: PlanTexture) => void }) {
  return (
    <div className="plan-edge-toggle">
      <span className="small muted">Texture</span>
      <div className="plan-segment" role="group" aria-label="Texture">
        {options.map((option) => (
          <button key={option} type="button" className={value === option ? "on" : ""} aria-pressed={value === option} onClick={() => onChange(option)}>
            {TEXTURE_LABELS[option]}
          </button>
        ))}
      </div>
    </div>
  );
}

// Patterns for the textures. Their tiles are sized in metres, so they keep their real size when zoomed.
function TextureDefs({ mpp }: { mpp: number | null }) {
  const m = (metres: number) => (mpp ? metres / mpp : metres * 10);
  const grass = m(0.5);
  const brickW = m(0.42);
  const brickH = m(0.21);
  const stone = m(0.8);
  const gravel = m(0.3);
  return (
    <defs>
      <pattern id="plan-texture-grass" patternUnits="userSpaceOnUse" width={grass} height={grass}>
        <rect width={grass} height={grass} fill="#a9cc8e" />
        <path
          d={`M${m(0.08)} ${m(0.45)} L${m(0.13)} ${m(0.2)} M${m(0.3)} ${m(0.48)} L${m(0.33)} ${m(0.22)} M${m(0.42)} ${m(0.42)} L${m(0.46)} ${m(0.18)}`}
          stroke="#7aa35c"
          strokeWidth={m(0.03)}
          strokeLinecap="round"
          fill="none"
        />
      </pattern>
      <pattern id="plan-texture-brick" patternUnits="userSpaceOnUse" width={brickW} height={brickH}>
        <rect width={brickW} height={brickH} fill="#e8e2d6" />
        <rect x={m(0.01)} y={m(0.01)} width={brickW - m(0.02)} height={brickH - m(0.02)} fill="#b8603f" />
      </pattern>
      <pattern id="plan-texture-stone" patternUnits="userSpaceOnUse" width={stone} height={stone}>
        <rect width={stone} height={stone} fill="#c9c5bb" stroke="#8f8a80" strokeWidth={m(0.03)} />
      </pattern>
      <pattern id="plan-texture-gravel" patternUnits="userSpaceOnUse" width={gravel} height={gravel}>
        <rect width={gravel} height={gravel} fill="#d9d0bc" />
        {[
          [0.08, 0.1],
          [0.21, 0.22],
          [0.12, 0.25],
          [0.25, 0.07],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={m(x)} cy={m(y)} r={m(0.03)} fill="#9a8f7c" />
        ))}
      </pattern>
    </defs>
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

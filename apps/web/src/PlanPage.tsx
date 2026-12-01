import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import {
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
import "./plan.css";

type Point = [number, number];
type Mode = "view" | "scale" | "draw";

const KIND_LABELS: Record<PlanShapeKind, string> = {
  boundary: "Boundary",
  building: "Building",
  patio: "Patio",
  garage: "Garage",
  tree: "Tree",
  bed: "Planting bed",
  other: "Other",
};

const FILL: Record<PlanShapeKind, string> = {
  boundary: "none",
  building: "#c9ccc4",
  patio: "#e6dcc8",
  garage: "#9aa29a",
  tree: "#8fbf7f",
  bed: "#b9d9a8",
  other: "#d7dbe3",
};

const MIN_POINTS: Record<PlanShapeKind, number> = { boundary: 3, building: 3, patio: 3, garage: 3, tree: 3, bed: 3, other: 3 };

// Distances and areas are in pixels here; the scale turns them into metres.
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

function messageOf(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.";
}

interface Props {
  brief: Brief;
  onBack: () => void;
}

// The plan: the base sketch, calibrated to metres, with the boundary and the shapes drawn on it.
export function PlanPage({ brief, onBack }: Props) {
  const [site, setSite] = useState<Site | null>(null);
  const [baseFileId, setBaseFileId] = useState<string | null>(null);
  const [metresPerPixel, setMetresPerPixel] = useState<number | null>(null);
  const [shapes, setShapes] = useState<PlanShape[]>([]);
  const [imageSize, setImageSize] = useState<{ w: number; h: number } | null>(null);
  const [mode, setMode] = useState<Mode>("view");
  const [drawKind, setDrawKind] = useState<PlanShapeKind>("building");
  const [drawLabel, setDrawLabel] = useState("");
  const [drawPoints, setDrawPoints] = useState<Point[]>([]);
  const [scalePoints, setScalePoints] = useState<Point[]>([]);
  const [distanceInput, setDistanceInput] = useState("");
  const [scaleDirty, setScaleDirty] = useState(false);
  const [shapesDirty, setShapesDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const imageFiles = useMemo(() => site?.files.filter((f) => f.mimeType.startsWith("image/")) ?? [], [site]);
  const onlyPdfs = site !== null && site.files.length > 0 && imageFiles.length === 0;

  useEffect(() => {
    Promise.all([getSite(brief.id), getPlan(brief.id)])
      .then(([loadedSite, plan]: [Site, Plan]) => {
        setSite(loadedSite);
        const firstImage = loadedSite.files.find((f) => f.mimeType.startsWith("image/"));
        setBaseFileId(plan.baseFileId ?? firstImage?.id ?? null);
        setMetresPerPixel(plan.metresPerPixel);
        setShapes(plan.shapes);
      })
      .catch((err) => setError(messageOf(err)))
      .finally(() => setLoading(false));
  }, [brief.id]);

  // The sketch's pixel size is the plan's coordinate space.
  useEffect(() => {
    setImageSize(null);
    if (!baseFileId) return;
    const image = new Image();
    image.onload = () => setImageSize({ w: image.naturalWidth, h: image.naturalHeight });
    image.onerror = () => setError("The sketch could not be loaded.");
    image.src = siteFileUrl(brief.id, baseFileId);
  }, [brief.id, baseFileId]);

  function pointFromEvent(event: MouseEvent<SVGSVGElement>): Point | null {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = event.clientX;
    pt.y = event.clientY;
    const p = pt.matrixTransform(ctm.inverse());
    return [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10];
  }

  function handleCanvasClick(event: MouseEvent<SVGSVGElement>) {
    if (!imageSize) return;
    const p = pointFromEvent(event);
    if (!p) return;
    if (mode === "scale" && scalePoints.length < 2) {
      setScalePoints([...scalePoints, p]);
    } else if (mode === "draw") {
      setDrawPoints([...drawPoints, p]);
    }
  }

  function applyScale() {
    const metres = Number(distanceInput.replace(",", "."));
    if (!Number.isFinite(metres) || metres <= 0) {
      setError("Enter the real distance between the two points, in metres.");
      return;
    }
    const pixels = Math.hypot(scalePoints[1][0] - scalePoints[0][0], scalePoints[1][1] - scalePoints[0][1]);
    if (pixels < 2) {
      setError("The two points are too close together. Mark two points further apart.");
      return;
    }
    setMetresPerPixel(metres / pixels);
    setScaleDirty(true);
    setScalePoints([]);
    setDistanceInput("");
    setMode("view");
    setError(null);
    setMessage(null);
  }

  function finishShape() {
    const needed = MIN_POINTS[drawKind];
    if (drawPoints.length < needed) {
      setError(`A ${KIND_LABELS[drawKind].toLowerCase()} needs at least ${needed} points.`);
      return;
    }
    const shape: PlanShape = {
      id: `new-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      kind: drawKind,
      label: drawLabel.trim() || KIND_LABELS[drawKind],
      points: drawPoints,
    };
    // A plan has one boundary, so drawing a new one replaces the old.
    setShapes((current) =>
      drawKind === "boundary" ? [...current.filter((s) => s.kind !== "boundary"), shape] : [...current, shape],
    );
    setShapesDirty(true);
    setDrawPoints([]);
    setDrawLabel("");
    setError(null);
    setMessage(null);
    setMode("view");
  }

  function removeShape(id: string) {
    setShapes((current) => current.filter((s) => s.id !== id));
    setShapesDirty(true);
    setMessage(null);
  }

  function chooseBase(id: string) {
    setBaseFileId(id);
    // A different sketch has its own scale, so the old one no longer applies.
    setMetresPerPixel(null);
    setScaleDirty(true);
    setScalePoints([]);
    setDrawPoints([]);
    setMessage(null);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      let latest: Plan | null = null;
      if (scaleDirty) {
        latest = await savePlanScale(brief.id, { baseFileId, metresPerPixel });
      }
      if (shapesDirty) {
        latest = await savePlanShapes(
          brief.id,
          shapes.map(({ kind, label, points }) => ({ kind, label, points })),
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

  const unsaved = scaleDirty || shapesDirty;
  const boundary = shapes.find((s) => s.kind === "boundary") ?? null;
  const metres = (pixels: number) => (metresPerPixel === null ? null : pixels * metresPerPixel);
  const boundaryLength = boundary ? metres(pathLength(boundary.points, true)) : null;
  const boundaryArea = boundary && metresPerPixel !== null ? polygonArea(boundary.points) * metresPerPixel ** 2 : null;

  const w = imageSize?.w ?? 1;
  const h = imageSize?.h ?? 1;
  const labelSize = Math.max(12, w / 70);
  const stroke = 2;
  const canvasMode = mode === "view" ? "" : " plan-canvas-active";

  function segmentLabels(points: Point[], closed: boolean) {
    if (metresPerPixel === null) return null;
    const count = closed ? points.length : points.length - 1;
    return Array.from({ length: count }, (_, i) => {
      const [ax, ay] = points[i];
      const [bx, by] = points[(i + 1) % points.length];
      const length = Math.hypot(bx - ax, by - ay) * metresPerPixel;
      return (
        <text key={i} x={(ax + bx) / 2} y={(ay + by) / 2} fontSize={labelSize * 0.8} className="plan-length">
          {length.toFixed(1)} m
        </text>
      );
    });
  }

  return (
    <section className="plan-page">
      <div className="toolbar">
        <h2>Plan for {displayName(brief)}</h2>
        <div className="actions plan-actions">
          {unsaved && <span className="muted small">Unsaved changes</span>}
          {message && <span className="muted small" role="status">{message}</span>}
          <button type="button" className="secondary" onClick={onBack}>
            Back to overview
          </button>
          <button type="button" onClick={() => void handleSave()} disabled={!unsaved || saving || loading}>
            {saving ? "Saving…" : "Save plan"}
          </button>
        </div>
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      <div className="plan-layout">
        <div className="plan-stage card">
          {loading && <p className="muted">Loading the plan…</p>}
          {!loading && !baseFileId && (
            <p className="muted">
              {onlyPdfs
                ? "The plan needs an image sketch (PNG, JPEG or WebP) as its base. PDFs cannot be used yet."
                : "Add a sketch on the site step first, then come back to draw the plan."}
            </p>
          )}
          {baseFileId && (
            <svg
              ref={svgRef}
              viewBox={`0 0 ${w} ${h}`}
              className={`plan-canvas${canvasMode}`}
              onClick={handleCanvasClick}
              role="img"
              aria-label="Site plan"
            >
              {imageSize && <image href={siteFileUrl(brief.id, baseFileId)} x={0} y={0} width={w} height={h} />}

              {shapes.map((shape) => {
                const c = centre(shape.points);
                const area = metresPerPixel !== null && shape.points.length >= 3 ? polygonArea(shape.points) * metresPerPixel ** 2 : null;
                return (
                  <g key={shape.id}>
                    <polygon
                      points={toSvg(shape.points)}
                      fill={FILL[shape.kind]}
                      fillOpacity={shape.kind === "boundary" ? 0 : 0.55}
                      stroke="#1d2a1f"
                      strokeWidth={stroke}
                      vectorEffect="non-scaling-stroke"
                    />
                    {shape.kind === "boundary" && segmentLabels(shape.points, true)}
                    <text x={c[0]} y={c[1]} fontSize={labelSize} textAnchor="middle" className="plan-label">
                      {shape.label}
                      {area !== null && ` · ${area.toFixed(1)} m²`}
                    </text>
                  </g>
                );
              })}

              {drawPoints.length > 0 && (
                <g>
                  <polyline points={toSvg(drawPoints)} fill="none" stroke="#2f6b3a" strokeWidth={stroke} vectorEffect="non-scaling-stroke" strokeDasharray="6 4" />
                  {segmentLabels(drawPoints, false)}
                  {drawPoints.map((p, i) => (
                    <circle key={i} cx={p[0]} cy={p[1]} r={labelSize * 0.25} fill="#2f6b3a" />
                  ))}
                </g>
              )}

              {scalePoints.length > 0 && (
                <g>
                  {scalePoints.length === 2 && (
                    <line x1={scalePoints[0][0]} y1={scalePoints[0][1]} x2={scalePoints[1][0]} y2={scalePoints[1][1]} stroke="#b4442c" strokeWidth={stroke} vectorEffect="non-scaling-stroke" />
                  )}
                  {scalePoints.map((p, i) => (
                    <circle key={i} cx={p[0]} cy={p[1]} r={labelSize * 0.3} fill="#b4442c" />
                  ))}
                </g>
              )}
            </svg>
          )}
        </div>

        <aside className="plan-side">
          <section className="card">
            <h3>Base sketch</h3>
            {imageFiles.length === 0 ? (
              <p className="muted small">No image sketch yet.</p>
            ) : (
              <select value={baseFileId ?? ""} onChange={(e) => chooseBase(e.target.value)}>
                {imageFiles.map((file) => (
                  <option key={file.id} value={file.id}>
                    {file.fileName}
                  </option>
                ))}
              </select>
            )}
          </section>

          <section className="card">
            <h3>Scale</h3>
            <p className="muted small">
              {metresPerPixel === null
                ? "Not set. Mark two points on the sketch whose real distance you know, then type that distance."
                : `Set. Each pixel is ${metresPerPixel.toFixed(3)} m.`}
            </p>
            {mode === "scale" && scalePoints.length < 2 && <p className="small">Click two points on the sketch.</p>}
            {scalePoints.length === 2 && (
              <div className="plan-row">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Distance in m"
                  aria-label="Real distance between the two points, in metres"
                  value={distanceInput}
                  onChange={(e) => setDistanceInput(e.target.value)}
                />
                <button type="button" onClick={applyScale}>Apply</button>
              </div>
            )}
            <button
              type="button"
              className="secondary"
              disabled={!imageSize}
              onClick={() => {
                setMode(mode === "scale" ? "view" : "scale");
                setScalePoints([]);
                setDrawPoints([]);
              }}
            >
              {mode === "scale" ? "Cancel scale" : "Set scale"}
            </button>
          </section>

          <section className="card">
            <h3>Boundary</h3>
            <p className="muted small">
              {boundary
                ? `Perimeter ${boundaryLength !== null ? `${boundaryLength.toFixed(1)} m` : "–"} · area ${boundaryArea !== null ? `${boundaryArea.toFixed(0)} m²` : "–"}`
                : "No boundary yet."}
            </p>
            <p className="muted small">Drawing a new boundary replaces the old one.</p>
          </section>

          <section className="card">
            <h3>Shapes</h3>
            <div className="plan-row">
              <select
                aria-label="Kind of shape"
                value={drawKind}
                onChange={(e) => setDrawKind(e.target.value as PlanShapeKind)}
              >
                {(Object.keys(KIND_LABELS) as PlanShapeKind[]).map((kind) => (
                  <option key={kind} value={kind}>
                    {KIND_LABELS[kind]}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Name (optional)"
                aria-label="Name of the shape"
                maxLength={80}
                value={drawLabel}
                onChange={(e) => setDrawLabel(e.target.value)}
              />
            </div>
            <div className="plan-row">
              <button
                type="button"
                onClick={() => {
                  setMode("draw");
                  setScalePoints([]);
                  setDrawPoints([]);
                }}
                disabled={!imageSize || mode === "draw"}
              >
                Start drawing
              </button>
              {mode === "draw" && (
                <>
                  <button type="button" onClick={finishShape}>Finish shape</button>
                  <button type="button" className="secondary" onClick={() => setDrawPoints(drawPoints.slice(0, -1))} disabled={drawPoints.length === 0}>
                    Undo point
                  </button>
                  <button type="button" className="secondary" onClick={() => { setDrawPoints([]); setMode("view"); }}>
                    Cancel
                  </button>
                </>
              )}
            </div>
            {mode === "draw" && <p className="muted small">Click the corners in order, then finish the shape.</p>}

            <ul className="plan-shape-list">
              {shapes.map((shape) => {
                const area = metresPerPixel !== null && shape.kind !== "boundary" ? polygonArea(shape.points) * metresPerPixel ** 2 : null;
                return (
                  <li key={shape.id}>
                    <span>
                      <strong>{shape.label}</strong>
                      <span className="muted small"> · {KIND_LABELS[shape.kind]}{area !== null ? ` · ${area.toFixed(1)} m²` : ""}</span>
                    </span>
                    <button type="button" className="secondary" onClick={() => removeShape(shape.id)}>
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </div>
    </section>
  );
}

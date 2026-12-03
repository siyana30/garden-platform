// Suggests paths and planting beds for the empty part of a plot.
// Straight paths and rectangular beds for formal and modern styles, curved paths and irregular beds for the rest.
// Everything is worked out in plan pixels; metres are converted with the plan's scale.
import type { PlanShape } from "./api";

type Point = [number, number];
export type LayoutStyle = "straight" | "organic";

export interface SuggestedShape {
  kind: "bed" | "path";
  label: string;
  points: Point[];
  smooth: boolean;
  widthM: number | null;
}

export interface Layout {
  style: LayoutStyle;
  shapes: SuggestedShape[];
  // Paths start at the entrances. Without one, only beds are suggested.
  hasEntrance: boolean;
}

const STRAIGHT_STYLES = [
  "Formal / Symmetrical Garden",
  "Modern / Contemporary Garden",
  "French Parterre / Potager",
  "Kitchen / Potager Garden",
  "Courtyard / Small-Space Garden",
  "Italian Renaissance / Villa Garden",
  "Moroccan / Moorish Courtyard Garden",
];

const PATH_WIDTH_M = 1.2;
const STRAIGHT_BED_HALF_M = { w: 1.2, h: 0.8 };
const ORGANIC_BED_RADIUS_M = 1.2;
// Keeps beds and paths this far from the boundary fence.
const MARGIN_M = 0.8;
// Keeps beds and paths this far from buildings, trees and other shapes.
const CLEAR_M = 0.6;
const BED_GAP_M = 0.5;
const MAX_BEDS = 14;
const SAMPLE_M = 0.5;

type Obstacle =
  | { type: "area"; points: Point[] }
  | { type: "round"; centre: Point; radius: number }
  | { type: "line"; points: Point[]; radius: number };

interface Context {
  mpp: number;
  boundary: Point[];
  obstacles: Obstacle[];
}

// The style decides the layout: the first style chosen for the project.
export function layoutStyleFor(styles: string[]): LayoutStyle | null {
  if (styles.length === 0) return null;
  return STRAIGHT_STYLES.includes(styles[0]) ? "straight" : "organic";
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq));
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
}

// Distance from a point to a polyline. A closed polyline also has its last edge back to the first point.
function distToLine(p: Point, pts: Point[], closed: boolean): number {
  let best = Infinity;
  const segments = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < segments; i++) {
    best = Math.min(best, distToSegment(p, pts[i], pts[(i + 1) % pts.length]));
  }
  return best;
}

function isFree(p: Point, radius: number, obstacles: Obstacle[], clear: number): boolean {
  for (const o of obstacles) {
    if (o.type === "round") {
      if (dist(p, o.centre) - o.radius < radius + clear) return false;
    } else if (o.type === "line") {
      if (distToLine(p, o.points, false) - o.radius < radius + clear) return false;
    } else if (pointInPolygon(p, o.points) || distToLine(p, o.points, true) < radius + clear) {
      return false;
    }
  }
  return true;
}

function insideBoundary(p: Point, radius: number, ctx: Context): boolean {
  return pointInPolygon(p, ctx.boundary) && distToLine(p, ctx.boundary, true) >= radius + MARGIN_M / ctx.mpp;
}

// A path may start at the fence (its entrance) and end at a patio edge, so the ends are not checked.
function pathIsClear(pts: Point[], ctx: Context): boolean {
  const half = PATH_WIDTH_M / 2 / ctx.mpp;
  const step = SAMPLE_M / ctx.mpp;
  // Wide enough to clear the entrance's own marker and the patio edge the path meets.
  const endZone = 3 / ctx.mpp;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const count = Math.max(1, Math.ceil(dist(pts[i], pts[i + 1]) / step));
    for (let s = 0; s <= count; s++) {
      const t = s / count;
      const p: Point = [ax + (bx - ax) * t, ay + (by - ay) * t];
      if (dist(p, first) < endZone || dist(p, last) < endZone) continue;
      if (!insideBoundary(p, half, ctx) || !isFree(p, half, ctx.obstacles, (CLEAR_M / 2) / ctx.mpp)) return false;
    }
  }
  return true;
}

// The point on a polygon's edges nearest to p.
function nearestOnPolygon(p: Point, polygon: Point[]): Point {
  let best: Point = polygon[0];
  let bestDist = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq));
    const q: Point = [a[0] + dx * t, a[1] + dy * t];
    if (dist(p, q) < bestDist) {
      bestDist = dist(p, q);
      best = q;
    }
  }
  return best;
}

function straightPath(e: Point, h: Point): Point[] {
  return [e, [e[0], h[1]], h];
}

// A gentle S-bend that leaves the entrance and reaches the hub.
function organicPath(e: Point, h: Point): Point[] {
  const dx = h[0] - e[0];
  const dy = h[1] - e[1];
  const length = Math.hypot(dx, dy);
  const nx = -dy / length;
  const ny = dx / length;
  const amp = 0.12 * length;
  const at = (t: number): Point => {
    const bulge = amp * Math.sin(Math.PI * t);
    return [e[0] + dx * t + nx * bulge, e[1] + dy * t + ny * bulge];
  };
  return [e, at(1 / 3), at(2 / 3), h];
}

// An irregular bed: a rough circle whose radius varies around its edge.
function blobPoints(centre: Point, radius: number, index: number): Point[] {
  const points: Point[] = [];
  for (let k = 0; k < 8; k++) {
    const theta = (k / 8) * 2 * Math.PI;
    const r = radius * (1 + 0.12 * Math.sin(3 * theta + index * 1.7));
    points.push([centre[0] + r * Math.cos(theta), centre[1] + r * Math.sin(theta)]);
  }
  return points;
}

function centroidOf(points: Point[]): Point {
  const n = points.length;
  return [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n];
}

export function suggestLayout(shapes: PlanShape[], styles: string[], mpp: number): Layout | null {
  const style = layoutStyleFor(styles);
  const boundaryShape = shapes.find((s) => s.kind === "boundary");
  if (!style || !boundaryShape || boundaryShape.points.length < 3) return null;

  const boundary = boundaryShape.points;
  const obstacles: Obstacle[] = [];
  for (const shape of shapes) {
    if (shape.kind === "boundary") continue;
    if (shape.kind === "path") {
      const radius = ((shape.widthM ?? PATH_WIDTH_M) / 2) / mpp;
      obstacles.push({ type: "line", points: shape.points, radius });
    } else if (shape.kind === "entrance") {
      obstacles.push({ type: "round", centre: shape.points[0], radius: 1 / mpp });
    } else if (shape.kind === "tree" || shape.circle) {
      obstacles.push({ type: "round", centre: shape.points[0], radius: (shape.radiusM ?? 1.5) / mpp });
    } else {
      obstacles.push({ type: "area", points: shape.points });
    }
  }

  const ctx: Context = { mpp, boundary, obstacles };
  const entrances = shapes.filter((s) => s.kind === "entrance").map((s) => s.points[0]);
  const patio = shapes.find((s) => s.kind === "patio");
  // The hub is where the paths meet: the patio if there is one, otherwise the middle of the plot.
  const hub: Point = patio ? centroidOf(patio.points) : centroidOf(boundary);

  const suggested: SuggestedShape[] = [];
  const pathLines: Point[][] = [];
  for (const entrance of entrances) {
    // With a patio, each path ends at the patio edge nearest its entrance.
    const target = patio ? nearestOnPolygon(entrance, patio.points) : hub;
    const route = style === "straight" ? straightPath(entrance, target) : organicPath(entrance, target);
    if (!pathIsClear(route, ctx)) continue;
    pathLines.push(route);
    suggested.push({ kind: "path", label: "Suggested path", points: route, smooth: style === "organic", widthM: PATH_WIDTH_M });
    // Later routes and beds must keep clear of this path.
    obstacles.push({ type: "line", points: route, radius: PATH_WIDTH_M / 2 / mpp });
  }

  const pathHalf = PATH_WIDTH_M / 2 / mpp;
  const gap = BED_GAP_M / mpp;
  const candidates: { centre: Point; radius: number; index: number }[] = [];
  if (style === "straight") {
    const xs = boundary.map((p) => p[0]);
    const ys = boundary.map((p) => p[1]);
    const halfW = STRAIGHT_BED_HALF_M.w / mpp;
    const halfH = STRAIGHT_BED_HALF_M.h / mpp;
    const radius = Math.hypot(halfW, halfH);
    const stepX = 2 * halfW + gap;
    const stepY = 2 * halfH + gap;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += stepX) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += stepY) {
        candidates.push({ centre: [x, y], radius, index: 0 });
      }
    }
  } else {
    const bedRadius = ORGANIC_BED_RADIUS_M / mpp;
    // Far enough from the path's edge to keep the clearance, plus a little room.
    const offset = pathHalf + bedRadius * 1.15 + CLEAR_M / mpp + 0.4 / mpp;
    for (const route of pathLines) {
      // Walk along each path and try a bed on each side.
      for (let i = 0; i < route.length - 1; i++) {
        const steps = Math.max(1, Math.round(dist(route[i], route[i + 1]) / (1.5 / mpp)));
        for (let s = 0; s < steps; s++) {
          const t = s / steps;
          const p: Point = [route[i][0] + (route[i + 1][0] - route[i][0]) * t, route[i][1] + (route[i + 1][1] - route[i][1]) * t];
          for (let k = 0; k < 8; k++) {
            const theta = (k / 8) * 2 * Math.PI;
            candidates.push({ centre: [p[0] + offset * Math.cos(theta), p[1] + offset * Math.sin(theta)], radius: bedRadius * 1.15, index: k });
          }
        }
      }
    }
    if (pathLines.length === 0) {
      for (const ring of [3, 5, 7, 9]) {
        for (let k = 0; k < 8; k++) {
          const theta = (k / 8) * 2 * Math.PI;
          const r = ring / mpp;
          candidates.push({ centre: [hub[0] + r * Math.cos(theta), hub[1] + r * Math.sin(theta)], radius: bedRadius * 1.15, index: k });
        }
      }
    }
  }

  const byHub = (a: { centre: Point }, b: { centre: Point }) => dist(a.centre, hub) - dist(b.centre, hub);
  // Beds beside the paths come first, nearest the hub. Then, for curved styles, a grid over the whole plot
  // fills whatever free space is left, so beds still appear when the paths take most of the room.
  const ordered = [...candidates].sort(byHub);
  if (style === "organic") {
    const r = ORGANIC_BED_RADIUS_M / mpp * 1.15;
    const step = 2 * r + gap;
    const xs = boundary.map((p) => p[0]);
    const ys = boundary.map((p) => p[1]);
    const grid: { centre: Point; radius: number; index: number }[] = [];
    let n = 0;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += step) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += step) {
        grid.push({ centre: [x, y], radius: r, index: n++ });
      }
    }
    ordered.push(...grid.sort(byHub));
  }
  const accepted: { centre: Point; radius: number }[] = [];
  for (const c of ordered) {
    if (accepted.length >= MAX_BEDS) break;
    if (!insideBoundary(c.centre, c.radius, ctx)) continue;
    if (!isFree(c.centre, c.radius, obstacles, CLEAR_M / mpp)) continue;
    if (accepted.some((a) => dist(a.centre, c.centre) < a.radius + c.radius + gap)) continue;
    accepted.push({ centre: c.centre, radius: c.radius });
    if (style === "straight") {
      const hw = STRAIGHT_BED_HALF_M.w / mpp;
      const hh = STRAIGHT_BED_HALF_M.h / mpp;
      const [x, y] = c.centre;
      suggested.push({
        kind: "bed",
        label: "Suggested bed",
        points: [
          [x - hw, y - hh],
          [x + hw, y - hh],
          [x + hw, y + hh],
          [x - hw, y + hh],
        ],
        smooth: false,
        widthM: null,
      });
    } else {
      suggested.push({
        kind: "bed",
        label: "Suggested bed",
        points: blobPoints(c.centre, ORGANIC_BED_RADIUS_M / mpp, c.index),
        smooth: true,
        widthM: null,
      });
    }
    obstacles.push({ type: "round", centre: c.centre, radius: c.radius + gap });
  }

  return { style, shapes: suggested, hasEntrance: entrances.length > 0 };
}

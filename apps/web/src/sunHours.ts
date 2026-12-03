// Direct sun hours for one place on the plan, averaged over the growing season.
// An obstacle blocks the sun at a point when it lies on the line from that point towards the sun, within the
// length its shadow would reach. That is the same shadow the sun view draws, so the two agree.
import type { PlanShape } from "./api";
import { sunPosition } from "./sun";

const RAD = Math.PI / 180;
// The 21st of each month from March to October.
const SAMPLE_MONTHS = ["03", "04", "05", "06", "07", "08", "09", "10"];
const STEP_HOURS = 0.25;
const DAY_START = 5;
const DAY_END = 21;
// Longest shadow considered, in metres. Matches the sun view.
const MAX_SHADOW_M = 60;
// Canopy lets through about half the light, so it counts as half a sunlit hour where it blocks.
const CANOPY_FACTOR = 0.5;

type Point = [number, number];

interface Blocker {
  heightM: number;
  solid: boolean;
  // Footprint polygon, or a circle for trees and round shapes.
  polygon: Point[] | null;
  centre: Point | null;
  radiusPx: number;
}

export interface AreaSunHours {
  id: string;
  label: string;
  kind: PlanShape["kind"];
  hours: number;
}

function blockersFrom(shapes: PlanShape[], mpp: number, excludeId: string): Blocker[] {
  const blockers: Blocker[] = [];
  for (const shape of shapes) {
    if (shape.id === excludeId || shape.heightM == null) continue;
    if (shape.kind === "path" || shape.kind === "entrance" || shape.light === "open") continue;
    const round = shape.kind === "tree" || shape.circle;
    if (round) {
      if (!shape.radiusM) continue;
      blockers.push({
        heightM: shape.heightM,
        solid: shape.light !== "canopy",
        polygon: null,
        centre: shape.points[0],
        radiusPx: shape.radiusM / mpp,
      });
    } else {
      blockers.push({
        heightM: shape.heightM,
        solid: shape.light !== "canopy",
        polygon: shape.points,
        centre: null,
        radiusPx: 0,
      });
    }
  }
  return blockers;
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

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = side(c, d, a);
  const d2 = side(c, d, b);
  const d3 = side(a, b, c);
  const d4 = side(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function segmentHitsCircle(a: Point, b: Point, centre: Point, radius: number): boolean {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((centre[0] - a[0]) * dx + (centre[1] - a[1]) * dy) / lengthSq));
  const x = a[0] + dx * t - centre[0];
  const y = a[1] + dy * t - centre[1];
  return x * x + y * y <= radius * radius;
}

function blocks(p: Point, end: Point, blocker: Blocker): boolean {
  if (blocker.polygon) {
    if (pointInPolygon(p, blocker.polygon)) return true;
    const poly = blocker.polygon;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      if (segmentsCross(p, end, poly[j], poly[i])) return true;
    }
    return false;
  }
  return segmentHitsCircle(p, end, blocker.centre as Point, blocker.radiusPx);
}

// Share of sunlight reaching a point at one moment: 0 in full shade, 1 in full sun.
function sunlightAt(p: Point, blockers: Blocker[], altitude: number, azimuth: number, northDeg: number, mpp: number): number {
  const tan = Math.tan(altitude * RAD);
  // Direction towards the sun, measured clockwise from the top of the sketch.
  const phi = (azimuth - northDeg) * RAD;
  const ux = Math.sin(phi);
  const uy = -Math.cos(phi);
  let factor = 1;
  for (const blocker of blockers) {
    const reachM = Math.min(blocker.heightM / tan, MAX_SHADOW_M);
    const end: Point = [p[0] + ux * (reachM / mpp), p[1] + uy * (reachM / mpp)];
    if (!blocks(p, end, blocker)) continue;
    if (blocker.solid) return 0;
    factor = Math.min(factor, CANOPY_FACTOR);
  }
  return factor;
}

// Average direct sun hours per day for a point, over the sample days of one year.
export function averageSunHours(
  point: Point,
  shapes: PlanShape[],
  excludeId: string,
  site: { latitude: number; longitude: number },
  year: number,
  northDeg: number,
  mpp: number,
): number {
  const blockers = blockersFrom(shapes, mpp, excludeId);
  let total = 0;
  for (const month of SAMPLE_MONTHS) {
    const date = `${year}-${month}-21`;
    for (let hour = DAY_START; hour < DAY_END; hour += STEP_HOURS) {
      const sun = sunPosition(site.latitude, site.longitude, date, hour);
      if (sun.altitude <= 0) continue;
      total += sunlightAt(point, blockers, sun.altitude, sun.azimuth, northDeg, mpp) * STEP_HOURS;
    }
  }
  return total / SAMPLE_MONTHS.length;
}

// Sun hours for every bed and patio on the plan. Each area is measured at the average of its corners.
export function areaSunHours(
  shapes: PlanShape[],
  site: { latitude: number; longitude: number },
  year: number,
  northDeg: number,
  mpp: number,
): AreaSunHours[] {
  return shapes
    .filter((shape) => shape.kind === "bed" || shape.kind === "patio")
    .map((shape) => {
      const n = shape.points.length;
      const centre: Point = [
        shape.points.reduce((sum, [x]) => sum + x, 0) / n,
        shape.points.reduce((sum, [, y]) => sum + y, 0) / n,
      ];
      return {
        id: shape.id,
        label: shape.label || (shape.kind === "bed" ? "Bed" : "Patio"),
        kind: shape.kind,
        hours: averageSunHours(centre, shapes, shape.id, site, year, northDeg, mpp),
      };
    });
}

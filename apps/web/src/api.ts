import type { Currency, MaintenanceLevel } from "./constants";

export interface Brief {
  id: string;
  clientName: string;
  householdSize: number;
  lifestyle: string;
  lifestyleTags: string[];
  zonesWanted: string[];
  budgetMin: number | null;
  budgetMax: number | null;
  currency: Currency;
  maintenanceTolerance: MaintenanceLevel;
  status: ProjectStatus;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// A project is a draft until it is completed on the overview step.
export type ProjectStatus = "draft" | "complete";

// One card on the overview: the brief plus where the project is and how far it has got.
export interface ProjectSummary extends Brief {
  placeName: string | null;
  country: string | null;
  hasLocation: boolean;
  styleCount: number;
}

// What the form sends. Budgets are always set: the sliders start at the full 500 to 50,000 range.
export type BriefInput = Omit<
  Brief,
  "id" | "budgetMin" | "budgetMax" | "status" | "completedAt" | "createdAt" | "updatedAt"
> & {
  budgetMin: number;
  budgetMax: number;
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  // A reply that is not JSON (for example, the dev proxy's error page) means the API did not answer.
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (data === null) {
      throw new ApiError(
        `The server returned an error (${res.status}). Check that the API and the database are running.`,
        res.status,
      );
    }
    const base = Array.isArray(data.errors) ? data.errors.join(" ") : data.error ?? `Request failed (${res.status}).`;
    const message = typeof data.detail === "string" ? `${base} (${data.detail})` : base;
    throw new ApiError(message, res.status);
  }
  return (data ?? {}) as T;
}

export async function me(): Promise<{ email: string } | null> {
  try {
    return await request<{ email: string }>("/api/auth/me");
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export function login(email: string, password: string): Promise<{ email: string }> {
  return request("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
}

export function logout(): Promise<{ ok: boolean }> {
  return request("/api/auth/logout", { method: "POST" });
}

export function listBriefs(): Promise<ProjectSummary[]> {
  return request("/api/briefs");
}

export function createBrief(input: BriefInput): Promise<Brief> {
  return request("/api/briefs", { method: "POST", body: JSON.stringify(input) });
}

export function updateBrief(id: string, input: BriefInput): Promise<Brief> {
  return request(`/api/briefs/${id}`, { method: "PUT", body: JSON.stringify(input) });
}

// Step 2: site map.
export type SiteFileKind = "sketch" | "cadastral" | "other";

export interface SiteFile {
  id: string;
  kind: SiteFileKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface Site {
  placeName: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  elevationM: number | null;
  soilTexture: number | null;
  vegetationDensity: number | null;
  gardenAreaM2: number | null;
  files: SiteFile[];
}

// A slider answer: a percentage from 0 to 100, or null for "not sure".
export type ScaleValue = number | null;

export interface StyleRecommendation {
  style: string;
  leaves: number;
  tags: string[];
}

export interface Climate {
  fromYear: number;
  toYear: number;
  yearsCounted: number;
  meanAnnualTemperatureC: number | null;
  averageColdestNightC: number | null;
  averageAnnualPrecipitationMm: number | null;
  usdaZoneEstimate: string | null;
  averageHotDaysPerYear: number | null;
  typicalLastSpringFrost: string | null;
  typicalFirstAutumnFrost: string | null;
  averageFrostFreeDays: number | null;
  averageLongestDrySpellDays: number | null;
  longestDrySpellDays: number | null;
  longestDrySpellYear: number | null;
  averageSummerRainMm: number | null;
  summerRainSharePct: number | null;
  averageSummerEvaporationMm: number | null;
  averageSummerWaterDeficitMm: number | null;
  averageSunshineHoursPerYear: number | null;
  highestTemperatureC: number | null;
  highestTemperatureDate: string | null;
  source: string;
}

export interface PlaceResult {
  name: string;
  admin1: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
  elevation: number | null;
}

export function searchPlaces(query: string): Promise<PlaceResult[]> {
  return request(`/api/geo/search?q=${encodeURIComponent(query)}`);
}

export function getSite(briefId: string): Promise<Site> {
  return request(`/api/briefs/${briefId}/site`);
}

export function saveSite(
  briefId: string,
  place: Pick<PlaceResult, "name" | "country" | "latitude" | "longitude"> & { elevation: number | null },
): Promise<Site> {
  const body = {
    placeName: place.name,
    country: place.country ?? "",
    latitude: place.latitude,
    longitude: place.longitude,
    elevationM: place.elevation,
  };
  return request(`/api/briefs/${briefId}/site`, { method: "PUT", body: JSON.stringify(body) });
}

export function getClimate(briefId: string): Promise<Climate> {
  return request(`/api/briefs/${briefId}/site/climate`);
}

export function siteFileUrl(briefId: string, fileId: string): string {
  return `/api/briefs/${briefId}/site/files/${fileId}`;
}

export function deleteSiteFile(briefId: string, fileId: string): Promise<{ ok: boolean }> {
  return request(`/api/briefs/${briefId}/site/files/${fileId}`, { method: "DELETE" });
}

// The file goes up as the raw body, so it does not use the JSON helper.
export async function uploadSiteFile(briefId: string, file: File, kind: SiteFileKind): Promise<SiteFile> {
  const res = await fetch(`/api/briefs/${briefId}/site/files`, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "X-File-Name": encodeURIComponent(file.name),
      "X-File-Kind": kind,
    },
    body: file,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(data?.error ?? `The upload failed (${res.status}).`, res.status);
  }
  return data as SiteFile;
}

export function saveGardenArea(briefId: string, gardenAreaM2: number | null): Promise<Site> {
  return request(`/api/briefs/${briefId}/site/area`, {
    method: "PUT",
    body: JSON.stringify({ gardenAreaM2 }),
  });
}

export function saveSitePlot(
  briefId: string,
  plot: { soilTexture: ScaleValue; vegetationDensity: ScaleValue },
): Promise<Site> {
  return request(`/api/briefs/${briefId}/site/plot`, { method: "PUT", body: JSON.stringify(plot) });
}

export function getRecommendations(
  briefId: string,
  plot: { soilTexture: ScaleValue; vegetationDensity: ScaleValue },
): Promise<StyleRecommendation[]> {
  const params = new URLSearchParams();
  if (plot.soilTexture !== null) params.set("soilTexture", String(plot.soilTexture));
  if (plot.vegetationDensity !== null) params.set("vegetationDensity", String(plot.vegetationDensity));
  return request<{ styles: StyleRecommendation[] }>(
    `/api/briefs/${briefId}/site/recommendations?${params.toString()}`,
  ).then((data) => data.styles);
}

export function getStyles(briefId: string): Promise<string[]> {
  return request<{ styles: string[] }>(`/api/briefs/${briefId}/styles`).then((data) => data.styles);
}

export function saveStyles(briefId: string, styles: string[]): Promise<string[]> {
  return request<{ styles: string[] }>(`/api/briefs/${briefId}/styles`, {
    method: "PUT",
    body: JSON.stringify({ styles }),
  }).then((data) => data.styles);
}

export function completeBrief(id: string): Promise<Brief> {
  return request(`/api/briefs/${id}/complete`, { method: "POST" });
}

export type PlanShapeKind = "boundary" | "building" | "patio" | "garage" | "tree" | "bed" | "other" | "path" | "entrance" | "lawn";
// How much light an obstacle lets through: solid walls and fences, open railings, or a canopy of leaves.
export type PlanLight = "solid" | "open" | "canopy";
// The surface of a lawn or path: plain colour, or a texture drawn on the canvas.
export type PlanTexture = "none" | "grass" | "brick" | "stone" | "gravel";

// A shape on the plan. Points are in pixels of the base sketch.
export interface PlanShape {
  id: string;
  kind: PlanShapeKind;
  label: string;
  points: [number, number][];
  // Trees only: the crown radius in metres. The point is the centre of the crown.
  radiusM: number | null;
  // Curved edges: the points are passed through by a smooth curve instead of straight lines.
  smooth: boolean;
  // Circles are "other" shapes drawn as a perfect circle. The point is the centre, the radius is in metres.
  circle: boolean;
  // Colour for "other" shapes only. Null means the default colour.
  colour: PlanColour | null;
  // Height in metres, entered by hand. Used for shadows later.
  heightM: number | null;
  light: PlanLight | null;
  // Paths only: the width in metres.
  widthM: number | null;
  texture: PlanTexture;
}

export type PlanColour = "green" | "blue" | "red" | "yellow" | "purple";

export interface Plan {
  baseFileId: string | null;
  metresPerPixel: number | null;
  canvasWidth: number | null;
  canvasHeight: number | null;
  // Degrees clockwise from the top of the sketch to north. Null means not set.
  northDeg: number | null;
  shapes: PlanShape[];
}

export function getPlan(briefId: string): Promise<Plan> {
  return request(`/api/briefs/${briefId}/plan`);
}

export interface PlantOption {
  scientificName: string;
  commonName: string;
  family: string | null;
  kind: "tree" | "shrub" | "perennial" | "grass" | "groundcover" | "climber" | "bulb";
  hardyZone: number;
  heightM: number | null;
  spreadM: number | null;
  sun: "full" | "part" | "shade";
  moisture: "dry" | "medium" | "wet";
  droughtTolerant: boolean;
  flowerColour: string;
  foliageColour: string;
  reviewed: boolean;
}

// Plants that survive the site's USDA zone and suit the sun on an area (full, part or shade).
export function getPlantOptions(briefId: string, zone: string, area: "full" | "part" | "shade"): Promise<PlantOption[]> {
  const query = new URLSearchParams({ zone, area });
  return request<{ plants: PlantOption[] }>(`/api/briefs/${briefId}/plants?${query}`).then((data) => data.plants);
}

export function savePlanScale(
  briefId: string,
  scale: {
    baseFileId: string | null;
    metresPerPixel: number | null;
    canvasWidth?: number | null;
    canvasHeight?: number | null;
    northDeg?: number | null;
  },
): Promise<Plan> {
  return request(`/api/briefs/${briefId}/plan/scale`, { method: "PUT", body: JSON.stringify(scale) });
}

export function savePlanShapes(
  briefId: string,
  shapes: {
    kind: PlanShapeKind;
    label: string;
    points: [number, number][];
    radiusM: number | null;
    smooth: boolean;
    circle: boolean;
    colour: PlanColour | null;
    heightM: number | null;
    light: PlanLight | null;
    widthM: number | null;
    texture: PlanTexture;
  }[],
): Promise<Plan> {
  return request(`/api/briefs/${briefId}/plan/shapes`, { method: "PUT", body: JSON.stringify({ shapes }) });
}

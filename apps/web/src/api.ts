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
  createdAt: string;
  updatedAt: string;
}

// What the form sends. Budgets are always set: the sliders start at the full 500 to 50,000 range.
export type BriefInput = Omit<
  Brief,
  "id" | "budgetMin" | "budgetMax" | "createdAt" | "updatedAt"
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

export function listBriefs(): Promise<Brief[]> {
  return request("/api/briefs");
}

export function createBrief(input: BriefInput): Promise<Brief> {
  return request("/api/briefs", { method: "POST", body: JSON.stringify(input) });
}

export function updateBrief(id: string, input: BriefInput): Promise<Brief> {
  return request(`/api/briefs/${id}`, { method: "PUT", body: JSON.stringify(input) });
}

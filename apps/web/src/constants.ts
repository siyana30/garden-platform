// Keep in sync with apps/api/src/validation.ts.
export const ZONE_OPTIONS = [
  "Patio or seating",
  "Lawn",
  "Vegetable beds",
  "Flower beds",
  "Play area",
  "Pond or water feature",
  "Fruit trees",
  "Greenhouse",
] as const;

export const MAINTENANCE_LEVELS = ["very_low", "low", "medium", "high", "very_high"] as const;

export const MAINTENANCE_LABELS: Record<(typeof MAINTENANCE_LEVELS)[number], string> = {
  very_low: "Very low",
  low: "Low",
  medium: "Medium",
  high: "High",
  very_high: "Very high",
};

// v1 budgets are in euro only.
export const CURRENCIES = ["EUR"] as const;

export const BUDGET_MIN = 500;
export const BUDGET_MAX = 50000;
export const BUDGET_STEP = 500;

export type MaintenanceLevel = (typeof MAINTENANCE_LEVELS)[number];
export type Currency = (typeof CURRENCIES)[number];

export function formatEuro(amount: number): string {
  return `€${amount.toLocaleString("en-US")}`;
}

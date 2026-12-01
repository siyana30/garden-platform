// Keep the web copies in apps/web/src/constants.ts in sync with these values.
export const MAINTENANCE_LEVELS = ["very_low", "low", "medium", "high", "very_high"] as const;
// v1 budgets are in euro only.
export const CURRENCIES = ["EUR"] as const;
export const BUDGET_MIN = 500;
export const BUDGET_MAX = 50000;
export const BUDGET_STEP = 500;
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

export type MaintenanceLevel = (typeof MAINTENANCE_LEVELS)[number];
export type Currency = (typeof CURRENCIES)[number];

export interface BriefInput {
  clientName: string;
  householdSize: number;
  lifestyle: string;
  zonesWanted: string[];
  budgetMin: number;
  budgetMax: number;
  currency: Currency;
  maintenanceTolerance: MaintenanceLevel;
}

export type ParseResult = { ok: true; value: BriefInput } | { ok: false; errors: string[] };

// A budget is a whole number of euro from BUDGET_MIN to BUDGET_MAX, in steps of BUDGET_STEP.
function parseBudget(value: unknown): number | "invalid" {
  const amount = Number(value);
  const valid =
    Number.isInteger(amount) &&
    amount >= BUDGET_MIN &&
    amount <= BUDGET_MAX &&
    amount % BUDGET_STEP === 0;
  return valid ? amount : "invalid";
}

export function parseBrief(body: unknown): ParseResult {
  const input = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const errors: string[] = [];

  const clientName = typeof input.clientName === "string" ? input.clientName.trim() : "";
  if (!clientName) errors.push("Client name is required.");
  if (clientName.length > 120) errors.push("Client name must be 120 characters or fewer.");

  const householdSize = Number(input.householdSize);
  if (!Number.isInteger(householdSize) || householdSize < 1 || householdSize > 20) {
    errors.push("Household size must be a whole number from 1 to 20.");
  }

  const lifestyle = typeof input.lifestyle === "string" ? input.lifestyle.trim() : "";
  if (lifestyle.length > 500) errors.push("Lifestyle notes must be 500 characters or fewer.");

  const rawZones = Array.isArray(input.zonesWanted) ? input.zonesWanted : [];
  const zonesWanted = rawZones.filter((zone): zone is string => typeof zone === "string");
  const allowedZones: readonly string[] = ZONE_OPTIONS;
  const unknownZones = zonesWanted.filter((zone) => !allowedZones.includes(zone));
  if (unknownZones.length > 0) errors.push(`Unknown zones: ${unknownZones.join(", ")}.`);

  const budgetMin = parseBudget(input.budgetMin);
  const budgetMax = parseBudget(input.budgetMax);
  if (budgetMin === "invalid" || budgetMax === "invalid") {
    errors.push(`Budget must be between ${BUDGET_MIN} and ${BUDGET_MAX} EUR, in steps of ${BUDGET_STEP}.`);
  } else if (budgetMin > budgetMax) {
    errors.push("The minimum budget cannot be above the maximum budget.");
  }

  const currency = input.currency === undefined ? "EUR" : input.currency;
  if (!(CURRENCIES as readonly unknown[]).includes(currency)) {
    errors.push("Currency must be EUR.");
  }

  const maintenance = input.maintenanceTolerance;
  if (!(MAINTENANCE_LEVELS as readonly unknown[]).includes(maintenance)) {
    errors.push("Maintenance tolerance must be very low, low, medium, high or very high.");
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      clientName,
      householdSize,
      lifestyle,
      zonesWanted: [...new Set(zonesWanted)],
      // Both budget values are numbers here: any "invalid" was rejected above.
      budgetMin: budgetMin as number,
      budgetMax: budgetMax as number,
      currency: currency as Currency,
      maintenanceTolerance: maintenance as MaintenanceLevel,
    },
  };
}

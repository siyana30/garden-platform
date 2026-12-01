// Keep the web copies in apps/web/src/constants.ts in sync with these values.
export const MAINTENANCE_LEVELS = ["very_low", "low", "medium", "high", "very_high"] as const;
// v1 budgets are in euro only.
export const CURRENCIES = ["EUR"] as const;
export const BUDGET_MIN = 500;
export const BUDGET_MAX = 50000;
export const BUDGET_STEP = 500;
// Zones are grouped for the form's tabs. Names are stored exactly as written here.
export const ZONE_GROUPS = [
  {
    name: "Living, Dining & Entertaining",
    zones: [
      "Main Dining & Lounge Patio",
      "Outdoor Kitchen / BBQ & Summer Kitchen",
      "Fire Pit / Sunken Conversation Area",
      "Morning Coffee / Reading Nook",
      "Hammock / Daybed Lounge",
    ],
  },
  {
    name: "Productive & Edible",
    zones: [
      "Kitchen Vegetable Garden (Potager)",
      "Culinary & Medicinal Herb Spiral / Bed",
      "Orchard & Nut Grove",
      "Berry Patch / Fruit Cage",
      "Greenhouse / Polytunnel / Cold Frames",
    ],
  },
  {
    name: "Ornamental & Ecological",
    zones: [
      "Pollinator & Perennial Border",
      "Dry / Gravel / Rockery (Xeriscape) Garden",
      "Woodland / Shade Garden",
      "Cut Flower Garden",
      "Sensory / Aromatic Garden",
      "Rewilded / Native Meadow Zone",
    ],
  },
  {
    name: "Water, Wellness & Play",
    zones: [
      "Water Feature / Wildlife Pond",
      "Plunge Pool / Natural Swimming Pond",
      "Wellness / Sauna & Cold Plunge Corner",
      "Open Lawn / Activity Turf",
      "Pet & Play Zone",
    ],
  },
  {
    name: "Utility, Work & Transition",
    zones: [
      "Composting & Soil-Building Station",
      "Potting Shed & Tool Storage",
      "Firewood & Bulk Material Storage",
      "Service & Utility Corridor",
      "Threshold / Entryway & Transition Paths",
    ],
  },
] as const;

export const ZONE_OPTIONS: readonly string[] = ZONE_GROUPS.flatMap((group) => group.zones);

// Suggestion tags shown under the lifestyle note. Stored exactly as written here.
export const LIFESTYLE_TAGS: readonly string[] = [
  "Children",
  "Pets",
  "Multi-generational access",
  "Relax and chill",
  "Workout and movement",
  "Wellness and recovery",
  "Mindfulness and nature watching",
  "Entertainment",
  "Work from outdoors",
  "Morning and evening rituals",
  "Homegrown food",
  "Hands-on gardening",
  "Low maintenance",
  "DIY and projects",
  "Privacy and seclusion",
];

export type MaintenanceLevel = (typeof MAINTENANCE_LEVELS)[number];
export type Currency = (typeof CURRENCIES)[number];

export interface BriefInput {
  clientName: string;
  householdSize: number;
  lifestyle: string;
  lifestyleTags: string[];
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
  // Optional while the project is a draft; completing it requires a name.
  if (clientName.length > 120) errors.push("Client name must be 120 characters or fewer.");

  const householdSize = Number(input.householdSize);
  if (!Number.isInteger(householdSize) || householdSize < 1 || householdSize > 20) {
    errors.push("Household size must be a whole number from 1 to 20.");
  }

  const lifestyle = typeof input.lifestyle === "string" ? input.lifestyle.trim() : "";
  if (lifestyle.length > 500) errors.push("Lifestyle notes must be 500 characters or fewer.");

  const rawTags = Array.isArray(input.lifestyleTags) ? input.lifestyleTags : [];
  const lifestyleTags = rawTags.filter((tag): tag is string => typeof tag === "string");
  const allowedTags: readonly string[] = LIFESTYLE_TAGS;
  const unknownTags = lifestyleTags.filter((tag) => !allowedTags.includes(tag));
  if (unknownTags.length > 0) errors.push(`Unknown lifestyle tags: ${unknownTags.join(", ")}.`);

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
      lifestyleTags: [...new Set(lifestyleTags)],
      zonesWanted: [...new Set(zonesWanted)],
      // Both budget values are numbers here: any "invalid" was rejected above.
      budgetMin: budgetMin as number,
      budgetMax: budgetMax as number,
      currency: currency as Currency,
      maintenanceTolerance: maintenance as MaintenanceLevel,
    },
  };
}

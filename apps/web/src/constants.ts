// Keep in sync with apps/api/src/validation.ts.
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

// Suggestion tags under the lifestyle note. Keep in sync with apps/api/src/validation.ts.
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

// The platform's steps, in order. Only step 1 is built so far.
export const PLATFORM_STEPS = [
  { number: 1, name: "Brief" },
  { number: 2, name: "Site map" },
  { number: 3, name: "Style" },
  { number: 4, name: "Overview map" },
] as const;

// Drafts may have no client name yet.
export const UNTITLED_PROJECT = "Untitled project";
export const displayName = (brief: { clientName: string }) => brief.clientName.trim() || UNTITLED_PROJECT;

export const HOUSEHOLD_MIN = 1;
export const HOUSEHOLD_MAX = 20;

export const BUDGET_MIN = 500;
export const BUDGET_MAX = 50000;
export const BUDGET_STEP = 500;

export type MaintenanceLevel = (typeof MAINTENANCE_LEVELS)[number];
export type Currency = (typeof CURRENCIES)[number];

export function formatEuro(amount: number): string {
  return `€${amount.toLocaleString("en-US")}`;
}

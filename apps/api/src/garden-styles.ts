// Garden styles a designer can choose for a brief, grouped as in the design list.
// Names must match the web app's list (apps/web/src/garden-styles.ts) exactly.
export const GARDEN_STYLE_GROUPS: { title: string; styles: string[] }[] = [
  {
    title: "Informal, Naturalistic & Ecological Styles",
    styles: [
      "Cottage Garden",
      "Naturalistic / Prairie / Meadow Garden",
      "Wildlife / Pollinator Garden",
      "Woodland / Forest Garden",
      "Permaculture / Edible Forest Garden",
      "Rewilding / Low-Intervention Garden",
    ],
  },
  {
    title: "Arid, Gravel & Climate-Adapted Styles",
    styles: [
      "Mediterranean Garden",
      "Xeriscape / Gravel / Rockery Garden",
      "Desert / Succulents & Cacti Garden",
      "Alpine Garden",
      "Tropical / Subtropical Garden",
    ],
  },
  {
    title: "Formal, Geometric & Architectural Styles",
    styles: [
      "Formal / Symmetrical Garden",
      "Modern / Contemporary Garden",
      "French Parterre / Potager",
      "Italian Renaissance / Villa Garden",
      "English Landscape Parkland",
    ],
  },
  {
    title: "Cultural & Traditional Styles",
    styles: [
      "Japanese Garden",
      "Zen / Dry Landscape (Karesansui)",
      "Chinese Scholar's Garden",
      "Moroccan / Moorish Courtyard Garden",
      "Spanish / Hacienda Garden",
      "Nordic / Scandinavian Garden",
      "English Country Garden",
    ],
  },
  {
    title: "Functional, Thematic & Specialty Styles",
    styles: [
      "Kitchen / Potager Garden",
      "Sensory / Therapeutic Garden",
      "Monochrome / Color-Themed Garden",
      "Courtyard / Small-Space Garden",
      "Coastal / Salt-Tolerant Garden",
    ],
  },
];

export const GARDEN_STYLES: readonly string[] = GARDEN_STYLE_GROUPS.flatMap((group) => group.styles);
export const MAX_GARDEN_STYLES = 5;

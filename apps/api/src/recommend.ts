// Recommends garden styles from the site's climate, the plot inputs (soil, vegetation density)
// and the lifestyle tags chosen in the brief. Pure functions only.

import type { ClimateSummary } from "./site-data.js";
import { GARDEN_STYLES } from "./garden-styles.js";

// What each style needs. wet: -1 dry to 1 wet. heat and cold: how much each is tolerated (0 to 1).
// soil: 1 sandy to 5 clay. shade: 0 full sun to 1 full shade.
interface StyleProfile {
  wet: number;
  heat: number;
  cold: number;
  soil: number;
  shade: number;
}

export const STYLE_PROFILES: Record<string, StyleProfile> = {
  "Cottage Garden": { wet: 0.3, heat: 0.5, cold: 0.6, soil: 3, shade: 0.6 },
  "Naturalistic / Prairie / Meadow Garden": { wet: 0, heat: 0.7, cold: 0.6, soil: 2, shade: 0.1 },
  "Wildlife / Pollinator Garden": { wet: 0.2, heat: 0.5, cold: 0.5, soil: 3, shade: 0.4 },
  "Woodland / Forest Garden": { wet: 0.5, heat: 0.2, cold: 0.7, soil: 3, shade: 1 },
  "Permaculture / Edible Forest Garden": { wet: 0.3, heat: 0.5, cold: 0.5, soil: 3, shade: 0.5 },
  "Rewilding / Low-Intervention Garden": { wet: 0.2, heat: 0.7, cold: 0.7, soil: 3, shade: 0.6 },
  "Mediterranean Garden": { wet: -0.8, heat: 0.9, cold: 0.4, soil: 2, shade: 0 },
  "Xeriscape / Gravel / Rockery Garden": { wet: -0.9, heat: 0.8, cold: 0.6, soil: 1, shade: 0.1 },
  "Desert / Succulents & Cacti Garden": { wet: -1, heat: 1, cold: 0.2, soil: 1, shade: 0 },
  "Alpine Garden": { wet: 0.2, heat: 0.1, cold: 1, soil: 1, shade: 0.3 },
  "Tropical / Subtropical Garden": { wet: 0.8, heat: 0.9, cold: 0, soil: 3, shade: 0.6 },
  "Formal / Symmetrical Garden": { wet: 0, heat: 0.6, cold: 0.5, soil: 3, shade: 0.4 },
  "Modern / Contemporary Garden": { wet: 0, heat: 0.7, cold: 0.5, soil: 2, shade: 0.5 },
  "French Parterre / Potager": { wet: 0.1, heat: 0.6, cold: 0.5, soil: 3, shade: 0.1 },
  "Italian Renaissance / Villa Garden": { wet: -0.4, heat: 0.9, cold: 0.4, soil: 2, shade: 0.1 },
  "English Landscape Parkland": { wet: 0.3, heat: 0.5, cold: 0.6, soil: 3, shade: 0.5 },
  "Japanese Garden": { wet: 0.4, heat: 0.4, cold: 0.5, soil: 3, shade: 0.8 },
  "Zen / Dry Landscape (Karesansui)": { wet: -0.2, heat: 0.5, cold: 0.5, soil: 2, shade: 0.3 },
  "Chinese Scholar's Garden": { wet: 0.3, heat: 0.5, cold: 0.5, soil: 3, shade: 0.7 },
  "Moroccan / Moorish Courtyard Garden": { wet: 0, heat: 0.9, cold: 0.3, soil: 2, shade: 0.8 },
  "Spanish / Hacienda Garden": { wet: -0.2, heat: 0.9, cold: 0.4, soil: 2, shade: 0.5 },
  "Nordic / Scandinavian Garden": { wet: 0.1, heat: 0.1, cold: 1, soil: 3, shade: 0.5 },
  "English Country Garden": { wet: 0.3, heat: 0.4, cold: 0.6, soil: 3, shade: 0.4 },
  "Kitchen / Potager Garden": { wet: 0.2, heat: 0.5, cold: 0.5, soil: 3, shade: 0.1 },
  "Sensory / Therapeutic Garden": { wet: 0.1, heat: 0.6, cold: 0.5, soil: 2, shade: 0.4 },
  "Monochrome / Color-Themed Garden": { wet: 0, heat: 0.5, cold: 0.5, soil: 3, shade: 0.4 },
  "Courtyard / Small-Space Garden": { wet: 0, heat: 0.6, cold: 0.5, soil: 3, shade: 0.6 },
  "Coastal / Salt-Tolerant Garden": { wet: -0.2, heat: 0.7, cold: 0.5, soil: 1, shade: 0.1 },
};

// Lifestyle tags and their effect on each style: +2 strong match, +1 match, -1 conflict, -2 strong conflict.
export const TAG_EFFECTS: Record<string, Record<string, number>> = {
  Children: {
    "Cottage Garden": 1,
    "Woodland / Forest Garden": 1,
    "Permaculture / Edible Forest Garden": 1,
    "Kitchen / Potager Garden": 1,
    "Formal / Symmetrical Garden": -1,
    "Japanese Garden": -1,
  },
  Pets: {
    "Naturalistic / Prairie / Meadow Garden": 1,
    "Cottage Garden": 1,
    "Woodland / Forest Garden": 1,
    "Japanese Garden": -1,
    "Zen / Dry Landscape (Karesansui)": -1,
    "French Parterre / Potager": -1,
  },
  "Multi-generational access": {
    "English Country Garden": 1,
    "Spanish / Hacienda Garden": 1,
    "Modern / Contemporary Garden": 1,
    "Alpine Garden": -1,
    "Rewilding / Low-Intervention Garden": -1,
    "Xeriscape / Gravel / Rockery Garden": -1,
  },
  "Relax and chill": {
    "Mediterranean Garden": 1,
    "Japanese Garden": 1,
    "Spanish / Hacienda Garden": 1,
    "Moroccan / Moorish Courtyard Garden": 1,
    "Sensory / Therapeutic Garden": 1,
    "Woodland / Forest Garden": 1,
  },
  "Workout and movement": {
    "Modern / Contemporary Garden": 1,
    "Kitchen / Potager Garden": 1,
    "Permaculture / Edible Forest Garden": 1,
  },
  "Wellness and recovery": {
    "Nordic / Scandinavian Garden": 2,
    "Sensory / Therapeutic Garden": 2,
    "Japanese Garden": 1,
    "Woodland / Forest Garden": 1,
    "Moroccan / Moorish Courtyard Garden": 1,
  },
  "Mindfulness and nature watching": {
    "Wildlife / Pollinator Garden": 2,
    "Japanese Garden": 2,
    "Woodland / Forest Garden": 1,
    "Naturalistic / Prairie / Meadow Garden": 1,
    "Chinese Scholar's Garden": 1,
    "Rewilding / Low-Intervention Garden": 1,
  },
  Entertainment: {
    "Spanish / Hacienda Garden": 2,
    "Italian Renaissance / Villa Garden": 2,
    "Mediterranean Garden": 1,
    "Modern / Contemporary Garden": 1,
    "Courtyard / Small-Space Garden": 1,
    "Rewilding / Low-Intervention Garden": -1,
  },
  "Work from outdoors": {
    "Woodland / Forest Garden": 1,
    "Mediterranean Garden": 1,
    "Nordic / Scandinavian Garden": 1,
    "Desert / Succulents & Cacti Garden": -1,
  },
  "Morning and evening rituals": {
    "Sensory / Therapeutic Garden": 2,
    "Mediterranean Garden": 1,
    "Cottage Garden": 1,
    "Chinese Scholar's Garden": 1,
  },
  "Homegrown food": {
    "Kitchen / Potager Garden": 2,
    "French Parterre / Potager": 2,
    "Permaculture / Edible Forest Garden": 2,
    "Cottage Garden": 1,
    "Mediterranean Garden": 1,
    "Desert / Succulents & Cacti Garden": -1,
    "Alpine Garden": -1,
    "Zen / Dry Landscape (Karesansui)": -1,
  },
  "Hands-on gardening": {
    "Cottage Garden": 2,
    "Permaculture / Edible Forest Garden": 2,
    "Kitchen / Potager Garden": 2,
    "Wildlife / Pollinator Garden": 1,
    "Naturalistic / Prairie / Meadow Garden": 1,
    "Rewilding / Low-Intervention Garden": -1,
  },
  "Low maintenance": {
    "Rewilding / Low-Intervention Garden": 2,
    "Xeriscape / Gravel / Rockery Garden": 2,
    "Desert / Succulents & Cacti Garden": 2,
    "Naturalistic / Prairie / Meadow Garden": 2,
    "Woodland / Forest Garden": 1,
    "Coastal / Salt-Tolerant Garden": 1,
    "Mediterranean Garden": 1,
    "Formal / Symmetrical Garden": -2,
    "French Parterre / Potager": -2,
    "English Country Garden": -2,
    "Italian Renaissance / Villa Garden": -1,
    "Cottage Garden": -1,
    "Japanese Garden": -1,
  },
  "DIY and projects": {
    "Modern / Contemporary Garden": 1,
    "Chinese Scholar's Garden": 1,
    "Permaculture / Edible Forest Garden": 1,
    "Moroccan / Moorish Courtyard Garden": 1,
  },
  "Privacy and seclusion": {
    "Woodland / Forest Garden": 2,
    "Japanese Garden": 2,
    "Chinese Scholar's Garden": 2,
    "Moroccan / Moorish Courtyard Garden": 2,
    "Courtyard / Small-Space Garden": 2,
    "Nordic / Scandinavian Garden": 1,
    "Spanish / Hacienda Garden": 1,
    "English Landscape Parkland": -2,
    "Naturalistic / Prairie / Meadow Garden": -1,
  },
};

export interface PlotInputs {
  soilPercent: number | null; // 0 sandy to 100 clay
  densityPercent: number | null; // 0 open to 100 dense
}

export interface StyleRecommendation {
  style: string;
  leaves: number; // 1 to 6
  tags: string[]; // selected lifestyle tags that apply to this style
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const clamp01 = (value: number) => clamp(value, 0, 1);

export function recommendStyles(
  climate: Pick<ClimateSummary, "averageAnnualPrecipitationMm" | "averageHotDaysPerYear" | "averageColdestNightC">,
  plot: PlotInputs,
  lifestyleTags: string[],
): StyleRecommendation[] {
  // Location, scaled to 0 to 1 (wetIndex runs from -1 dry to 1 wet).
  const annualRain = climate.averageAnnualPrecipitationMm;
  const wetIndex = annualRain === null ? null : clamp((annualRain - 600) / 400, -1, 1);
  const heatIndex = climate.averageHotDaysPerYear === null ? null : clamp01(climate.averageHotDaysPerYear / 40);
  const coldIndex = climate.averageColdestNightC === null ? null : clamp01(-climate.averageColdestNightC / 20);

  return GARDEN_STYLES.map((style) => {
    const profile = STYLE_PROFILES[style];
    const fits: number[] = [];

    if (wetIndex !== null) fits.push(clamp01(1 - Math.abs(wetIndex - profile.wet) / 2));
    if (heatIndex !== null) {
      fits.push(heatIndex <= profile.heat ? 1 : clamp01(1 - (heatIndex - profile.heat) * 2));
    }
    if (coldIndex !== null) {
      fits.push(coldIndex <= profile.cold ? 1 : clamp01(1 - (coldIndex - profile.cold) * 2));
    }
    // The profile's soil value runs 1 (sandy) to 5 (clay); the slider gives 0 to 100%.
    if (plot.soilPercent !== null) {
      const soilScale = 1 + plot.soilPercent / 25;
      fits.push(clamp01(1 - Math.abs(soilScale - profile.soil) / 4));
    }
    if (plot.densityPercent !== null) {
      // Shade is judged both ways: full sun hurts shade lovers, and dense shade hurts sun lovers.
      const density = plot.densityPercent / 100;
      fits.push(clamp01(1 - Math.abs(density - profile.shade) * 1.2));
    }

    // With no inputs at all, the base is neutral rather than a guess.
    const base = fits.length ? fits.reduce((sum, fit) => sum + fit, 0) / fits.length : 0.5;

    const applied = lifestyleTags.filter((tag) => TAG_EFFECTS[tag]?.[style] !== undefined);
    const adjustment = clamp(
      lifestyleTags.reduce((sum, tag) => sum + (TAG_EFFECTS[tag]?.[style] ?? 0), 0),
      -2,
      2,
    );
    // The site and the lifestyle tags count equally when tags are chosen. With no tags, the site decides alone.
    const tagScore = (adjustment + 2) / 4;
    const combined = lifestyleTags.length > 0 ? 0.5 * base + 0.5 * tagScore : base;
    // Stretch the middle of the scale so the scores spread across 1 to 6 instead of bunching at 5.
    const stretched = clamp01((combined - 0.45) / 0.45);
    let leaves = clamp(Math.round(1 + stretched * 5), 1, 6);

    // Hard limits: a dry-season style on a very wet site, or a cold-sensitive style in a very cold place.
    if (wetIndex !== null && profile.wet <= -0.8 && wetIndex > 0.5) leaves = Math.min(leaves, 3);
    if (coldIndex !== null && coldIndex > 0.8 && profile.cold <= 0.2) leaves = Math.min(leaves, 2);

    return { style, leaves, tags: applied };
  });
}

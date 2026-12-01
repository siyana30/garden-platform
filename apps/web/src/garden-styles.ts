// Garden styles for step 3. Grouped as in the design list. The names must match
// apps/api/src/garden-styles.ts exactly, because the server checks the choice against it.
export interface GardenStyle {
  name: string;
  description: string;
}

export interface GardenStyleGroup {
  title: string;
  styles: GardenStyle[];
}

export const MAX_GARDEN_STYLES = 5;

export const GARDEN_STYLE_GROUPS: GardenStyleGroup[] = [
  {
    title: "Informal, Naturalistic & Ecological Styles",
    styles: [
      { name: "Cottage Garden", description: "Informal, abundant planting where perennials, self-seeding annuals, roses, herbs, and edibles mingle along winding paths." },
      { name: "Naturalistic / Prairie / Meadow Garden", description: "Mimics wild grasslands, meadows, or steppes using drifts of perennials and ornamental grasses that move in the wind and hold structure into winter." },
      { name: "Wildlife / Pollinator Garden", description: "Prioritizes native flora, nectar-rich blooms, seed heads, water sources, and undisturbed shelter for bees, birds, and beneficial insects." },
      { name: "Woodland / Forest Garden", description: "Layers canopy trees, understory shrubs, herbaceous perennials, and groundcovers to echo a natural forest floor." },
      { name: "Permaculture / Edible Forest Garden", description: "Designs perennial food-producing layers (trees, shrubs, vines, root crops, and soil-building groundcovers) as a self-reinforcing ecosystem." },
      { name: "Rewilding / Low-Intervention Garden", description: "Steps back from frequent mowing, pruning, or feeding so native species and local ecological cycles take the lead." },
    ],
  },
  {
    title: "Arid, Gravel & Climate-Adapted Styles",
    styles: [
      { name: "Mediterranean Garden", description: "Uses sun-loving, drought-adapted plants such as lavender, rosemary, sage, thyme, olives, and cypress, paired with warm stone, terracotta, and gravel." },
      { name: "Xeriscape / Gravel / Rockery Garden", description: "Relies on free-draining gravel, scree, or rock outcrops with drought-tolerant perennials, alpines, and succulents to cut summer water demand." },
      { name: "Desert / Succulents & Cacti Garden", description: "Highlights sculptural cacti, agaves, yuccas, and arid succulents set against coarse sand, grit, and architectural boulders." },
      { name: "Alpine Garden", description: "Recreates high-mountain scree and rocky ledges using compact, cold-hardy cushions, saxifrages, sedums, and gritty drainage." },
      { name: "Tropical / Subtropical Garden", description: "Creates lush, broad-leafed foliage, dramatic fronds, and vibrant blooms in warm or sheltered microclimates." },
    ],
  },
  {
    title: "Formal, Geometric & Architectural Styles",
    styles: [
      { name: "Formal / Symmetrical Garden", description: "Built around straight axes, clipped hedges, geometric parterres, balanced sightlines, and structured focal points." },
      { name: "Modern / Contemporary Garden", description: "Uses clean lines, concrete, steel, timber, or stone slabs, minimalist plant palettes, and strong architectural framing." },
      { name: "French Parterre / Potager", description: "Combines symmetrical, low-hedged geometric beds with ornamental vegetables, herbs, and fruit trained neatly along edges or espaliers." },
      { name: "Italian Renaissance / Villa Garden", description: "Features stone terraces, balustraded steps, cypress accents, symmetrical geometry, and classical water basins or fountains." },
      { name: "English Landscape Parkland", description: "Sweeping lawns, scattered tree clumps, gentle water features, and pastoral views designed to look like an idealized countryside estate." },
    ],
  },
  {
    title: "Cultural & Traditional Styles",
    styles: [
      { name: "Japanese Garden", description: "Emphasizes calm contemplation, asymmetry, natural stone, moss, water, pruned shrubs or pines, and borrowed scenery." },
      { name: "Zen / Dry Landscape (Karesansui)", description: "Uses raked gravel or sand to evoke water alongside carefully placed rocks and moss for quiet visual balance." },
      { name: "Chinese Scholar's Garden", description: "Pairs winding paths, rockwork, pavilions, water, and poetic plant symbolism into an intimate micro-landscape." },
      { name: "Moroccan / Moorish Courtyard Garden", description: "Centers on enclosed shade, patterned tilework, plaster walls, lush greenery, and cooling water channels or fountains." },
      { name: "Spanish / Hacienda Garden", description: "Combines tiled patios, shaded arcades, wrought iron, terracotta pots, and sun-tolerant flowering shrubs." },
      { name: "Nordic / Scandinavian Garden", description: "Favors pale wood, stone, clean functionality, birch or pine accents, and resilient cool-climate plantings suited to short summers." },
      { name: "English Country Garden", description: "Blends structured lawn or terrace edges with generous herbaceous borders, climbing roses, and classic garden benches." },
    ],
  },
  {
    title: "Functional, Thematic & Specialty Styles",
    styles: [
      { name: "Kitchen / Potager Garden", description: "Treats food crops (vegetables, herbs, berries, and cut flowers) as the main visual feature rather than hiding them behind ornamentals." },
      { name: "Sensory / Therapeutic Garden", description: "Curates strong scents, varied leaf textures, soothing water sounds, and calming colors to support rest and sensory engagement." },
      { name: "Monochrome / Color-Themed Garden", description: "Restricts flower or foliage hues, such as all-white (\"moon garden\"), silver-and-blue, or fiery warm tones, for a cohesive mood." },
      { name: "Courtyard / Small-Space Garden", description: "Maximizes compact or walled plots using vertical climbers, container groupings, mirrors or light surfaces, and multi-purpose seating." },
      { name: "Coastal / Salt-Tolerant Garden", description: "Uses wind-stiff, salt-resistant grasses, shrubs, and hardy perennials suited to exposed, breezy sites." },
    ],
  },
];

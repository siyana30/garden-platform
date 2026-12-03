// Starter list of species for the plant catalogue. Edit freely: the import adds or skips by scientific name.
// The kind is set here, because it decides the role a plant plays in a design.
export type PlantKind = "tree" | "shrub" | "perennial" | "grass" | "groundcover" | "climber" | "bulb";

export interface SeedPlant {
  scientificName: string;
  kind: PlantKind;
  // Older or alternative names, tried if the main name is not found.
  synonyms?: string[];
}

export const PLANT_SEED: SeedPlant[] = [
  // Trees
  { scientificName: "Acer campestre", kind: "tree" },
  { scientificName: "Tilia cordata", kind: "tree" },
  { scientificName: "Sorbus aucuparia", kind: "tree" },
  { scientificName: "Cercis siliquastrum", kind: "tree" },
  { scientificName: "Fraxinus ornus", kind: "tree" },
  { scientificName: "Betula pendula", kind: "tree" },
  { scientificName: "Cornus mas", kind: "tree" },
  // Shrubs
  { scientificName: "Cotinus coggygria", kind: "shrub" },
  { scientificName: "Lavandula angustifolia", kind: "shrub" },
  { scientificName: "Viburnum opulus", kind: "shrub" },
  { scientificName: "Buxus sempervirens", kind: "shrub" },
  { scientificName: "Hydrangea paniculata", kind: "shrub" },
  { scientificName: "Philadelphus coronarius", kind: "shrub" },
  { scientificName: "Rosa rugosa", kind: "shrub" },
  { scientificName: "Spiraea japonica", kind: "shrub" },
  { scientificName: "Berberis thunbergii", kind: "shrub" },
  { scientificName: "Syringa vulgaris", kind: "shrub" },
  { scientificName: "Juniperus communis", kind: "shrub" },
  { scientificName: "Euonymus europaeus", kind: "shrub" },
  { scientificName: "Prunus spinosa", kind: "shrub" },
  // Perennials
  { scientificName: "Salvia nemorosa", kind: "perennial" },
  { scientificName: "Nepeta racemosa", kind: "perennial" },
  { scientificName: "Echinacea purpurea", kind: "perennial" },
  { scientificName: "Rudbeckia fulgida", kind: "perennial" },
  { scientificName: "Geranium macrorrhizum", kind: "perennial" },
  { scientificName: "Achillea millefolium", kind: "perennial" },
  { scientificName: "Perovskia atriplicifolia", kind: "perennial", synonyms: ["Salvia yangii"] },
  { scientificName: "Sedum spectabile", kind: "perennial", synonyms: ["Hylotelephium spectabile"] },
  { scientificName: "Hemerocallis fulva", kind: "perennial" },
  { scientificName: "Iris sibirica", kind: "perennial" },
  { scientificName: "Aster novae-angliae", kind: "perennial", synonyms: ["Symphyotrichum novae-angliae"] },
  { scientificName: "Eryngium planum", kind: "perennial" },
  { scientificName: "Stachys byzantina", kind: "perennial" },
  { scientificName: "Veronica spicata", kind: "perennial" },
  // Grasses
  { scientificName: "Stipa tenuissima", kind: "grass", synonyms: ["Nassella tenuissima"] },
  { scientificName: "Festuca glauca", kind: "grass" },
  { scientificName: "Molinia caerulea", kind: "grass" },
  { scientificName: "Panicum virgatum", kind: "grass" },
  { scientificName: "Pennisetum alopecuroides", kind: "grass", synonyms: ["Cenchrus alopecuroides"] },
  { scientificName: "Deschampsia cespitosa", kind: "grass" },
  // Groundcovers
  { scientificName: "Vinca minor", kind: "groundcover" },
  { scientificName: "Thymus serpyllum", kind: "groundcover" },
  { scientificName: "Ajuga reptans", kind: "groundcover" },
  { scientificName: "Lamium maculatum", kind: "groundcover" },
  { scientificName: "Pachysandra terminalis", kind: "groundcover" },
  // Climbers
  { scientificName: "Clematis vitalba", kind: "climber" },
  { scientificName: "Hedera helix", kind: "climber" },
  { scientificName: "Parthenocissus quinquefolia", kind: "climber" },
  { scientificName: "Wisteria sinensis", kind: "climber" },
  // Bulbs
  { scientificName: "Allium cristophii", kind: "bulb" },
  { scientificName: "Crocus vernus", kind: "bulb" },
  { scientificName: "Galanthus nivalis", kind: "bulb" },
  { scientificName: "Narcissus poeticus", kind: "bulb" },
];

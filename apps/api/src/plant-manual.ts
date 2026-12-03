// Provisional growing data for the starter plant list, drafted from general horticultural references.
// NOT checked against a source yet. Every entry is stored with reviewed = false until a person has checked it.
//
// hardyZone: the coldest USDA zone the plant is generally hardy to (1 coldest, 13 warmest).
// sun: "full" (6+ hours of direct sun), "part" (3-6 hours), "shade" (under 3 hours).
// moisture: "dry", "medium" or "wet" soil.
// droughtTolerant: true if the plant copes well with long dry spells once established.

export type ManualSun = "full" | "part" | "shade";
export type ManualMoisture = "dry" | "medium" | "wet";

export interface ManualPlant {
  hardyZone: number;
  sun: ManualSun;
  moisture: ManualMoisture;
  droughtTolerant: boolean;
  // Set when the Trefle height is misleading, for example a climber recorded in its ground-trailing form.
  heightM?: number;
}

export const MANUAL_PLANTS: Record<string, ManualPlant> = {
  // Trees
  "Acer campestre": { hardyZone: 4, sun: "part", moisture: "medium", droughtTolerant: true },
  "Tilia cordata": { hardyZone: 3, sun: "full", moisture: "medium", droughtTolerant: false },
  "Sorbus aucuparia": { hardyZone: 3, sun: "full", moisture: "medium", droughtTolerant: false },
  "Cercis siliquastrum": { hardyZone: 6, sun: "full", moisture: "medium", droughtTolerant: true },
  "Fraxinus ornus": { hardyZone: 5, sun: "full", moisture: "medium", droughtTolerant: true },
  "Betula pendula": { hardyZone: 2, sun: "full", moisture: "medium", droughtTolerant: false },
  "Cornus mas": { hardyZone: 5, sun: "part", moisture: "medium", droughtTolerant: true },
  // Shrubs
  "Cotinus coggygria": { hardyZone: 4, sun: "full", moisture: "dry", droughtTolerant: true },
  "Lavandula angustifolia": { hardyZone: 5, sun: "full", moisture: "dry", droughtTolerant: true },
  "Viburnum opulus": { hardyZone: 3, sun: "part", moisture: "medium", droughtTolerant: false },
  "Buxus sempervirens": { hardyZone: 5, sun: "part", moisture: "medium", droughtTolerant: false },
  "Hydrangea paniculata": { hardyZone: 3, sun: "full", moisture: "medium", droughtTolerant: false },
  "Philadelphus coronarius": { hardyZone: 4, sun: "full", moisture: "medium", droughtTolerant: false },
  "Rosa rugosa": { hardyZone: 2, sun: "full", moisture: "medium", droughtTolerant: true },
  "Spiraea japonica": { hardyZone: 4, sun: "full", moisture: "medium", droughtTolerant: false },
  "Berberis thunbergii": { hardyZone: 4, sun: "full", moisture: "medium", droughtTolerant: true },
  "Syringa vulgaris": { hardyZone: 3, sun: "full", moisture: "medium", droughtTolerant: true },
  "Juniperus communis": { hardyZone: 2, sun: "full", moisture: "dry", droughtTolerant: true },
  "Euonymus europaeus": { hardyZone: 4, sun: "part", moisture: "medium", droughtTolerant: false },
  "Prunus spinosa": { hardyZone: 4, sun: "full", moisture: "medium", droughtTolerant: true },
  // Perennials
  "Salvia nemorosa": { hardyZone: 4, sun: "full", moisture: "dry", droughtTolerant: true },
  "Nepeta racemosa": { hardyZone: 4, sun: "full", moisture: "dry", droughtTolerant: true },
  "Echinacea purpurea": { hardyZone: 3, sun: "full", moisture: "medium", droughtTolerant: true },
  "Rudbeckia fulgida": { hardyZone: 3, sun: "full", moisture: "medium", droughtTolerant: true },
  "Geranium macrorrhizum": { hardyZone: 4, sun: "part", moisture: "medium", droughtTolerant: true },
  "Achillea millefolium": { hardyZone: 3, sun: "full", moisture: "dry", droughtTolerant: true },
  "Perovskia atriplicifolia": { hardyZone: 5, sun: "full", moisture: "dry", droughtTolerant: true },
  "Sedum spectabile": { hardyZone: 3, sun: "full", moisture: "dry", droughtTolerant: true },
  "Hemerocallis fulva": { hardyZone: 3, sun: "part", moisture: "medium", droughtTolerant: true },
  "Iris sibirica": { hardyZone: 3, sun: "full", moisture: "wet", droughtTolerant: false },
  "Aster novae-angliae": { hardyZone: 4, sun: "full", moisture: "medium", droughtTolerant: false },
  "Eryngium planum": { hardyZone: 4, sun: "full", moisture: "dry", droughtTolerant: true },
  "Stachys byzantina": { hardyZone: 4, sun: "full", moisture: "dry", droughtTolerant: true },
  "Veronica spicata": { hardyZone: 3, sun: "full", moisture: "medium", droughtTolerant: true },
  // Grasses
  "Stipa tenuissima": { hardyZone: 6, sun: "full", moisture: "dry", droughtTolerant: true },
  "Festuca glauca": { hardyZone: 5, sun: "full", moisture: "dry", droughtTolerant: true },
  "Molinia caerulea": { hardyZone: 4, sun: "full", moisture: "wet", droughtTolerant: false },
  "Panicum virgatum": { hardyZone: 4, sun: "full", moisture: "medium", droughtTolerant: true },
  "Pennisetum alopecuroides": { hardyZone: 5, sun: "full", moisture: "medium", droughtTolerant: true },
  "Deschampsia cespitosa": { hardyZone: 3, sun: "part", moisture: "wet", droughtTolerant: false },
  // Groundcovers
  "Vinca minor": { hardyZone: 4, sun: "part", moisture: "medium", droughtTolerant: false },
  "Thymus serpyllum": { hardyZone: 4, sun: "full", moisture: "dry", droughtTolerant: true },
  "Ajuga reptans": { hardyZone: 3, sun: "part", moisture: "medium", droughtTolerant: false },
  "Lamium maculatum": { hardyZone: 4, sun: "part", moisture: "medium", droughtTolerant: false },
  "Pachysandra terminalis": { hardyZone: 5, sun: "shade", moisture: "medium", droughtTolerant: false },
  // Climbers
  "Clematis vitalba": { hardyZone: 4, sun: "full", moisture: "medium", droughtTolerant: true },
  "Hedera helix": { hardyZone: 5, sun: "part", moisture: "medium", droughtTolerant: true },
  "Parthenocissus quinquefolia": { hardyZone: 4, sun: "part", moisture: "medium", droughtTolerant: true, heightM: 20 },
  "Wisteria sinensis": { hardyZone: 5, sun: "full", moisture: "medium", droughtTolerant: true },
  // Bulbs
  "Allium cristophii": { hardyZone: 4, sun: "full", moisture: "dry", droughtTolerant: true },
  "Crocus vernus": { hardyZone: 3, sun: "full", moisture: "medium", droughtTolerant: false },
  "Galanthus nivalis": { hardyZone: 3, sun: "part", moisture: "medium", droughtTolerant: false },
  "Narcissus poeticus": { hardyZone: 4, sun: "full", moisture: "medium", droughtTolerant: false },
};

// Simple line icons for the plan toolbar. Stroke uses the current colour.
const base = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export const HandIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M8 13V5a1.5 1.5 0 0 1 3 0v6m0-2V3.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V13m0-1a1.5 1.5 0 0 1 3 0v3a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L4.5 15a1.6 1.6 0 0 1 2.4-2L8 14" /></svg>
);

export const RulerIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M3 16 16 3l5 5L8 21z" /><path d="M7 12l2 2M10 9l2 2M13 6l2 2" /></svg>
);

// Fence: a line with posts, used for the boundary.
export const FenceIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M3 9h18M3 15h18" /><path d="M5 5v14M12 5v14M19 5v14" /></svg>
);

export const HouseIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M3 11 12 4l9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-5h4v5" /></svg>
);

export const PatioIcon = () => (
  <svg {...base} aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="1" /><path d="M3 9h18M3 15h18M9 3v18M15 3v18" /></svg>
);

export const LawnIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M3 20h18" /><path d="M6 20c0-4-1-6-3-8M9 20c0-5 1-8 0-12M12 20c0-6 2-9 4-13M15 20c0-4 1-7 4-9M18 20c0-3 0-5 2-6" /></svg>
);

export const GarageIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M3 10 12 4l9 6v10H3z" /><path d="M7 20v-6h10v6M7 17h10" /></svg>
);

export const TreeIcon = () => (
  <svg {...base} aria-hidden="true"><circle cx="12" cy="10" r="6.5" /><path d="M12 16.5V21" /></svg>
);

export const BedIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M12 21V11" /><path d="M12 11c0-4 3-6 7-6 0 4-3 6-7 6z" /><path d="M12 14c0-3-2.5-5-6-5 0 3 2.5 5 6 5z" /></svg>
);

export const OtherIcon = () => (
  <svg {...base} aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" strokeDasharray="3 3" /></svg>
);

export const UndoIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></svg>
);

export const CheckIcon = () => (
  <svg {...base} aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7" /></svg>
);

export const CloseIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
);

export const PlusIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
);

export const MinusIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M5 12h14" /></svg>
);

export const TrashIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
);

export const CircleIcon = () => (
  <svg {...base} aria-hidden="true"><circle cx="12" cy="12" r="8" strokeDasharray="3 3" /></svg>
);

// A winding path between two points.
export const PathIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M4 19c4-1 3-7 8-7s4-5 8-6" /></svg>
);

// An entrance: a gate or door marked as a point.
export const EntranceIcon = () => (
  <svg {...base} aria-hidden="true"><path d="M7 20V8l5-4 5 4v12" /><path d="M4 20h16" /></svg>
);

import { useState } from "react";
import { ZONE_GROUPS } from "./constants";
import "./zones.css";
import "./tags.css";

interface Props {
  selected: string[];
  onToggle: (zone: string) => void;
}

// One tab per zone group. Each tab shows a checkbox list of its zones.
export function ZoneTabs({ selected, onToggle }: Props) {
  const [active, setActive] = useState(0);
  const group = ZONE_GROUPS[active];

  return (
    <div className="zone-tabs">
      <div className="zone-tablist" role="tablist" aria-label="Zone groups">
        {ZONE_GROUPS.map((g, i) => {
          const count = g.zones.filter((z) => selected.includes(z)).length;
          return (
            <button
              key={g.name}
              type="button"
              role="tab"
              id={`zone-tab-${i}`}
              aria-selected={i === active}
              aria-controls="zone-panel"
              className={i === active ? "zone-tab active" : "zone-tab"}
              onClick={() => setActive(i)}
            >
              {g.name}
              {count > 0 && <span className="zone-count">{count}</span>}
            </button>
          );
        })}
      </div>

      <div className="zone-panel" role="tabpanel" id="zone-panel" aria-labelledby={`zone-tab-${active}`}>
        {group.zones.map((zone) => {
          const isSelected = selected.includes(zone);
          return (
            <button
              key={zone}
              type="button"
              className={isSelected ? "tag selected" : "tag"}
              aria-pressed={isSelected}
              onClick={() => onToggle(zone)}
            >
              {isSelected && <span aria-hidden="true">✓ </span>}
              {zone}
            </button>
          );
        })}
      </div>
    </div>
  );
}

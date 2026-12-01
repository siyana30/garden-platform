import { MAINTENANCE_LABELS, MAINTENANCE_LEVELS, type MaintenanceLevel } from "./constants";

interface Props {
  value: MaintenanceLevel;
  onChange: (level: MaintenanceLevel) => void;
}

// A five-step slider from very low to very high.
export function MaintenanceSlider({ value, onChange }: Props) {
  return (
    <div>
      <input
        type="range"
        aria-label="Maintenance tolerance"
        className="single-slider"
        min={0}
        max={MAINTENANCE_LEVELS.length - 1}
        step={1}
        value={MAINTENANCE_LEVELS.indexOf(value)}
        onChange={(e) => onChange(MAINTENANCE_LEVELS[Number(e.target.value)])}
      />
      <div className="scale-labels">
        {MAINTENANCE_LEVELS.map((level) => (
          <span key={level} className={level === value ? "active" : undefined}>
            {MAINTENANCE_LABELS[level]}
          </span>
        ))}
      </div>
    </div>
  );
}

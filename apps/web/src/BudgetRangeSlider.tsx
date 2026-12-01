import { BUDGET_MAX, BUDGET_MIN, BUDGET_STEP, formatEuro } from "./constants";

interface Props {
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
}

const toPercent = (value: number) => ((value - BUDGET_MIN) / (BUDGET_MAX - BUDGET_MIN)) * 100;

// Two overlapping range inputs make one slider with a minimum and a maximum handle.
export function BudgetRangeSlider({ min, max, onChange }: Props) {
  return (
    <div>
      <div className="range-slider">
        <div className="range-track" />
        <div
          className="range-fill"
          style={{ left: `${toPercent(min)}%`, width: `${toPercent(max) - toPercent(min)}%` }}
        />
        <input
          type="range"
          aria-label="Minimum budget"
          min={BUDGET_MIN}
          max={BUDGET_MAX}
          step={BUDGET_STEP}
          value={min}
          onChange={(e) => onChange(Math.min(Number(e.target.value), max), max)}
        />
        <input
          type="range"
          aria-label="Maximum budget"
          min={BUDGET_MIN}
          max={BUDGET_MAX}
          step={BUDGET_STEP}
          value={max}
          onChange={(e) => onChange(min, Math.max(Number(e.target.value), min))}
        />
      </div>
      <p className="range-values">
        {formatEuro(min)} to {formatEuro(max)}
      </p>
    </div>
  );
}

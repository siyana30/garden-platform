import type { ScaleValue } from "./api";
import "./style.css";

// A slider from 0% to 100%, with "Not sure" (null). Unanswered counts as not sure.
export function ScaleInput({
  label,
  low,
  high,
  unit,
  value,
  disabled,
  onChange,
}: {
  label: string;
  low: string;
  high: string;
  unit: string;
  value: ScaleValue;
  disabled: boolean;
  onChange: (value: ScaleValue) => void;
}) {
  return (
    <div className="scale">
      <div className="scale-head">
        <strong>{label}</strong>
        <span className="scale-value">{value === null ? "Not sure" : `${value}% ${unit}`}</span>
      </div>
      <div className="scale-slider">
        <span className="scale-end">{low}</span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={value ?? 50}
          disabled={disabled}
          aria-label={`${label}: ${low} to ${high}`}
          aria-valuetext={value === null ? "Not sure" : `${value}% ${unit}`}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <span className="scale-end">{high}</span>
      </div>
      <button
        type="button"
        className={`scale-unsure ${value === null ? "selected" : ""}`}
        aria-pressed={value === null}
        disabled={disabled}
        onClick={() => onChange(null)}
      >
        Not sure
      </button>
    </div>
  );
}

export function describeScale(value: ScaleValue, unit: string): string {
  return value === null ? "not sure" : `${value}% ${unit}`;
}

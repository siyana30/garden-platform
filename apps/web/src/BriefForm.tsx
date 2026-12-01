import { useState, type FormEvent } from "react";
import { ApiError, createBrief, updateBrief, type Brief, type BriefInput } from "./api";
import { BudgetRangeSlider } from "./BudgetRangeSlider";
import { BUDGET_MAX, BUDGET_MIN, BUDGET_STEP, ZONE_OPTIONS } from "./constants";
import { MaintenanceSlider } from "./MaintenanceSlider";
import "./sliders.css";

interface Props {
  brief: Brief | null;
  onSaved: () => void;
  onCancel: () => void;
}

const emptyForm: BriefInput = {
  clientName: "",
  householdSize: 2,
  lifestyle: "",
  zonesWanted: [],
  budgetMin: BUDGET_MIN,
  budgetMax: BUDGET_MAX,
  currency: "EUR",
  maintenanceTolerance: "medium",
};

// Keep a budget on the slider's grid. Older briefs may have no budget, or one outside the range.
function toSliderValue(value: number | null, fallback: number): number {
  if (value === null) return fallback;
  const stepped = Math.round(value / BUDGET_STEP) * BUDGET_STEP;
  return Math.min(BUDGET_MAX, Math.max(BUDGET_MIN, stepped));
}

function toInput(brief: Brief): BriefInput {
  const min = toSliderValue(brief.budgetMin, BUDGET_MIN);
  return {
    clientName: brief.clientName,
    householdSize: brief.householdSize,
    lifestyle: brief.lifestyle,
    zonesWanted: brief.zonesWanted,
    budgetMin: min,
    budgetMax: Math.max(min, toSliderValue(brief.budgetMax, BUDGET_MAX)),
    currency: brief.currency,
    maintenanceTolerance: brief.maintenanceTolerance,
  };
}

export function BriefForm({ brief, onSaved, onCancel }: Props) {
  const [form, setForm] = useState<BriefInput>(brief ? toInput(brief) : emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const update = <K extends keyof BriefInput>(key: K, value: BriefInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  function toggleZone(zone: string) {
    setForm((current) => ({
      ...current,
      zonesWanted: current.zonesWanted.includes(zone)
        ? current.zonesWanted.filter((z) => z !== zone)
        : [...current.zonesWanted, zone],
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (brief) {
        await updateBrief(brief.id, form);
      } else {
        await createBrief(form);
      }
      onSaved();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof TypeError) {
        // fetch() itself failed: the API is not reachable.
        setError("Cannot reach the server. Check that the API is running on port 3001.");
      } else {
        setError("Could not save the brief. Please try again.");
      }
      console.error("Save brief failed:", err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card form" onSubmit={handleSubmit}>
      <h2>{brief ? "Edit brief" : "New brief"}</h2>

      <label>
        Client name
        <input required maxLength={120} value={form.clientName} onChange={(e) => update("clientName", e.target.value)} />
      </label>

      <label>
        Household size
        <input
          type="number"
          min={1}
          max={20}
          required
          value={form.householdSize}
          onChange={(e) => update("householdSize", Number(e.target.value))}
        />
      </label>

      <label>
        Lifestyle
        <textarea
          rows={3}
          maxLength={500}
          placeholder="How do they use their home and garden? Entertaining, children, pets, work from home…"
          value={form.lifestyle}
          onChange={(e) => update("lifestyle", e.target.value)}
        />
      </label>

      <fieldset>
        <legend>Zones wanted</legend>
        {ZONE_OPTIONS.map((zone) => (
          <label key={zone} className="check">
            <input type="checkbox" checked={form.zonesWanted.includes(zone)} onChange={() => toggleZone(zone)} />
            {zone}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Budget range (EUR, from 500 to 50,000)</legend>
        <BudgetRangeSlider
          min={form.budgetMin}
          max={form.budgetMax}
          onChange={(min, max) => setForm((current) => ({ ...current, budgetMin: min, budgetMax: max }))}
        />
      </fieldset>

      <fieldset>
        <legend>Maintenance tolerance</legend>
        <MaintenanceSlider
          value={form.maintenanceTolerance}
          onChange={(level) => update("maintenanceTolerance", level)}
        />
      </fieldset>

      {error && <p className="error" role="alert">{error}</p>}

      <div className="actions">
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save brief"}
        </button>
      </div>
    </form>
  );
}

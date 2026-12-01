import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, createBrief, updateBrief, type Brief, type BriefInput } from "./api";
import { BudgetRangeSlider } from "./BudgetRangeSlider";
import {
  BUDGET_MAX,
  BUDGET_MIN,
  BUDGET_STEP,
  HOUSEHOLD_MAX,
  HOUSEHOLD_MIN,
  LIFESTYLE_TAGS,
  ZONE_OPTIONS,
} from "./constants";
import { LifestyleField } from "./LifestyleField";
import { MaintenanceSlider } from "./MaintenanceSlider";
import { NumberStepper } from "./NumberStepper";
import { ZoneTabs } from "./ZoneTabs";
import "./sliders.css";

interface Props {
  brief: Brief | null;
  onSaved: () => void;
  onNext: (brief: Brief) => void;
  onCancel: () => void;
}

const emptyForm: BriefInput = {
  clientName: "",
  householdSize: 2,
  lifestyle: "",
  lifestyleTags: [],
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
    lifestyleTags: brief.lifestyleTags.filter((tag) => LIFESTYLE_TAGS.includes(tag)),
    // Drop zone names from the old list, which the API no longer accepts.
    zonesWanted: brief.zonesWanted.filter((zone) => ZONE_OPTIONS.includes(zone)),
    budgetMin: min,
    budgetMax: Math.max(min, toSliderValue(brief.budgetMax, BUDGET_MAX)),
    currency: brief.currency,
    maintenanceTolerance: brief.maintenanceTolerance,
  };
}

export function BriefForm({ brief, onSaved, onNext, onCancel }: Props) {
  const [form, setForm] = useState<BriefInput>(brief ? toInput(brief) : emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  // Bring the message into view, so a problem near the top or bottom of the form is seen.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [error]);

  const update = <K extends keyof BriefInput>(key: K, value: BriefInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  function toggleTag(tag: string) {
    setForm((current) => ({
      ...current,
      lifestyleTags: current.lifestyleTags.includes(tag)
        ? current.lifestyleTags.filter((t) => t !== tag)
        : [...current.lifestyleTags, tag],
    }));
  }

  function toggleZone(zone: string) {
    setForm((current) => ({
      ...current,
      zonesWanted: current.zonesWanted.includes(zone)
        ? current.zonesWanted.filter((z) => z !== zone)
        : [...current.zonesWanted, zone],
    }));
  }

  // Saves the brief and returns it, or returns null and shows the problem in the form.
  async function saveBrief(): Promise<Brief | null> {
    // Checked here, not by the browser, so every problem is shown in this form.
    if (!form.clientName.trim()) {
      setError("Client name is required.");
      return null;
    }
    setError(null);
    setSaving(true);
    try {
      return brief ? await updateBrief(brief.id, form) : await createBrief(form);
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
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await saveBrief()) onSaved();
  }

  // Save first, so nothing typed is lost, then move on to the site map.
  async function handleNext() {
    const saved = await saveBrief();
    if (saved) onNext(saved);
  }

  return (
    <form className="card form" onSubmit={handleSubmit} noValidate>
      <h2>{brief ? "Edit brief" : "New brief"}</h2>

      <label>
        Client name
        <input required maxLength={120} value={form.clientName} onChange={(e) => update("clientName", e.target.value)} />
      </label>

      <div className="field">
        <span>Household size</span>
        <NumberStepper
          label="household size"
          value={form.householdSize}
          min={HOUSEHOLD_MIN}
          max={HOUSEHOLD_MAX}
          onChange={(value) => update("householdSize", value)}
        />
      </div>

      <LifestyleField
        note={form.lifestyle}
        tags={form.lifestyleTags}
        onNoteChange={(note) => update("lifestyle", note)}
        onToggleTag={toggleTag}
      />

      <fieldset>
        <legend>Zones wanted</legend>
        <ZoneTabs selected={form.zonesWanted} onToggle={toggleZone} />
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

      {error && (
        <p className="error" role="alert" ref={errorRef}>
          {error}
        </p>
      )}

      <div className="actions form-footer">
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="secondary" disabled={saving}>
          {saving ? "Saving…" : "Save brief"}
        </button>
        <button type="button" disabled={saving} onClick={() => void handleNext()}>
          Next step: Site map →
        </button>
      </div>
    </form>
  );
}
